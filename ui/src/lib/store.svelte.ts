// État de l'application : moteur, catalogues (modèles, imprimantes,
// filaments), document (modèle et profils choisis, valeurs des paramètres par
// modèle), dernier calcul.
//
// - Toute modification du document passe par `edit()` qui empile un
//   instantané pour annuler / rétablir ; les modifications successives d'un
//   même champ fusionnent, un geste (`begin()` / `end()`) fait une étape.
// - Calcul en direct ; si le premier calcul d'un geste dépasse 60 ms, les
//   suivants attendent le relâchement (`deferred`, signalé dans la barre d'état).
// - Le document est mémorisé sur le poste 400 ms après chaque modification.
// - Préparation de l'impression : buse mémorisée par imprimante, placement et
//   adhésion dans le document (annulables comme le reste).
// - Profils de l'utilisateur (copies modifiées, imports) mémorisés sur le
//   poste à côté des profils livrés, jamais écrasés.
// - Projet (`.fabweave.json`, aussi embarqué dans chaque G-code) : nom,
//   modèle et profils recopiés, valeurs, préparation. À l'ouverture, un modèle
//   ou un profil au même texte qu'un existant est repris, sinon il est ajouté
//   à « Mes modèles » ou aux profils de l'utilisateur.
// - Bureau seulement : dossier de modèles surveillé (ses `.weave` forment un
//   groupe du catalogue, mis à jour à chaque modification), fichiers récents
//   et emplacement du projet ouvert (⌘S y réenregistre).

import { EngineClient } from './engine';
import { desktop, type FolderFile } from './desktop';
import { hasStrings, readList, readObject, remove, write } from './storage.svelte';
import { FILAMENT_FILES, MODEL_FILES, MOTIF_FILES, PRINTER_FILES } from './catalog';
import { storageKey } from './app';
import { renderThumb } from './thumbs';
import { theme } from './theme.svelte';
import { text as textOf } from './text';
import type {
  Adhesion,
  AnyProfile,
  FilamentProfile,
  FormInfo,
  ParamForm,
  FrameData,
  ImportedItem,
  ImportReport,
  Issue,
  LoadResult,
  ModelInfo,
  NozzleSetup,
  ParamValue,
  Placement,
  PrinterProfile,
  ProfileKind,
  Project,
  Setup,
  Values,
} from './types';

const DOC_KEY = storageKey('document.v1');
/** Modèles ouverts par l'utilisateur (texte complet), mémorisés sur le poste. */
const USER_KEY = storageKey('user-models.v1');
const DRAFT_KEY = storageKey('atelier.v1');
/** Modèle de l'atelier (R-015) : calculé en direct, hors des listes du catalogue. */
export const DRAFT_ID = 'atelier/brouillon';

/** Brouillon de l'atelier : le texte du modèle et le graphe de nœuds qui l'a écrit, s'il y en a un. */
export interface Draft {
  text: string;
  /** Graphe (JSON) ; `detached` : le code a été modifié à la main depuis. */
  graph: string | null;
  detached: boolean;
}

function readDraft(): Draft | null {
  const o = readObject(DRAFT_KEY);
  return typeof o.text === 'string' ? { text: o.text, graph: typeof o.graph === 'string' ? o.graph : null, detached: o.detached === true } : null;
}
/** Profils de l'utilisateur (TOML), mémorisés sur le poste. */
const PROFILES_KEY = storageKey('user-profiles.v1');
/** Dossier de modèles surveillé et fichiers récents (bureau), par poste. */
const FOLDER_KEY = storageKey('models-folder.v1');
const RECENT_KEY = storageKey('recent.v1');
const MAX_RECENT = 10;
/** Taille des vignettes (px CSS). */
const THUMB = 44;

interface UserFile {
  id: string;
  file: string;
  text: string;
}

function readUserFiles(): UserFile[] {
  return readList(USER_KEY, hasStrings('id', 'file', 'text'));
}

/** Identifiant d'un modèle de l'utilisateur d'après son nom de fichier. */
const userId = (file: string) =>
  'user/' + file.replace(/\.weave$/i, '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Identifiant d'un profil d'après son nom (minuscules ASCII et `_`, comme l'import du moteur). */
const profileSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** Profil de l'utilisateur : texte TOML et d'où il vient. */
export interface UserProfile {
  id: string;
  kind: ProfileKind;
  text: string;
  origin:
    | { type: 'copy'; from: string; name: string }
    | { type: 'import'; file: string; report: ImportReport }
    | { type: 'file'; file: string };
  /** Valeurs à la création (copie, import) : chaque valeur modifiée depuis a son ↺. */
  initial: AnyProfile;
}

const isUserProfile = (x: unknown): x is UserProfile =>
  hasStrings('id', 'kind', 'text')(x) &&
  (x.kind === 'printer' || x.kind === 'filament') &&
  typeof (x as Record<string, unknown>).origin === 'object' &&
  typeof (x as Record<string, unknown>).initial === 'object';

function readUserProfiles(): UserProfile[] {
  return readList(PROFILES_KEY, isUserProfile);
}

const BUILTIN: Record<ProfileKind, { id: string; text: string }[]> = { printer: PRINTER_FILES, filament: FILAMENT_FILES };
/** Au-delà, un geste passe en calcul au relâchement (ms). */
const SLOW_MS = 60;
const MAX_HISTORY = 100;

interface Doc {
  /** Nom du projet (vide : sans titre). */
  name: string;
  model: string;
  printer: string;
  filament: string;
  /** Valeurs modifiées par l'utilisateur, par modèle. */
  values: Record<string, Values>;
  /** Buse montée, par imprimante (vide : celle du profil). */
  nozzles: Record<string, NozzleSetup>;
  placement: Placement;
  adhesion: Adhesion;
}

export const DEFAULT_PLACEMENT: Placement = { rotation: 0, copies: [1, 1] };
/** Réglages proposés à la première activation (valeurs par défaut du moteur). */
export const BRIM: Extract<Adhesion, { type: 'brim' }> = { type: 'brim', width: 5, gap: 0.1 };
// Valeurs par défaut du moteur (`setup.rs`, RAFT_GAP, RAFT_MARGIN).
export const RAFT: Extract<Adhesion, { type: 'raft' }> = { type: 'raft', layers: 3, gap: 0.3, margin: 3 };

function readSaved(): Partial<Doc> {
  return readObject(DOC_KEY) as Partial<Doc>;
}

/** Formats d'export : G-code seul, ou paquet Bambu Lab. */
export type ExportFormat = 'gcode' | '3mf';

/** Fichier récent (bureau) : projet ou G-code ouvert, projet enregistré. */
export interface Recent {
  path: string;
  name: string;
}

function readRecent(): Recent[] {
  return readList(RECENT_KEY, hasStrings('path', 'name'));
}

/** Identifiant d'un modèle du dossier surveillé d'après son chemin relatif. */
const folderId = (path: string) =>
  'folder/' +
  path
    .replace(/\.weave$/i, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9/]+/g, '-')
    .replace(/(^|\/)-|-($|\/)/g, '$1$2');

export interface CatalogEntry {
  id: string;
  /** Livré avec FabWeave, ouvert par l'utilisateur (« Mes modèles »), du dossier surveillé, ou brouillon de l'atelier. */
  source: 'builtin' | 'user' | 'folder' | 'draft';
  /** Nom du fichier d'origine (modèles de l'utilisateur), chemin relatif (dossier surveillé). */
  file?: string;
  text: string;
  info?: ModelInfo;
  issues?: Issue[];
}

export interface ProfileEntry<T> {
  id: string;
  source: 'builtin' | 'user';
  text: string;
  /** Profil lu (même aux valeurs fautives, pour l'éditeur). */
  profile?: T;
  /** Erreurs de lecture ou de valeurs : le profil ne se charge pas. */
  issues?: Issue[];
  user?: UserProfile;
}

class Store {
  engine = new EngineClient();
  status = $state<'loading' | 'ready' | 'failed'>('loading');
  /** Cause de la dernière panne du moteur (détail technique). */
  engineError = $state('');
  /** Synchronisations en cours (chargement des profils, du modèle…) : pas d'export pendant ce temps. */
  syncing = $state(0);
  version = $state('');

  catalog = $state<CatalogEntry[]>([]);
  printers = $state<ProfileEntry<PrinterProfile>[]>([]);
  filaments = $state<ProfileEntry<FilamentProfile>[]>([]);

  doc = $state<Doc>({ name: '', model: '', printer: 'prusa_mk4s', filament: 'generic_pla', values: {}, nozzles: {}, placement: DEFAULT_PLACEMENT, adhesion: { type: 'none' } });

  model = $state<ModelInfo | null>(null);
  printer = $state<PrinterProfile | null>(null);
  filament = $state<FilamentProfile | null>(null);
  /** Messages de chargement (modèle ou profil illisible). */
  loadIssues = $state<Issue[]>([]);

  /** Vignettes par identifiant de modèle (data URL ; vide : le modèle ne se calcule pas), pour le thème courant. */
  thumbs = $state<Record<string, string>>({});
  #thumbTheme = '';
  #thumbRun: Promise<void> | null = null;
  #thumbAgain = false;
  #userFiles: UserFile[] = readUserFiles();
  draft = $state<Draft | null>(readDraft());
  #userProfiles: UserProfile[] = readUserProfiles();

  /** Bureau : dossier de modèles surveillé, son erreur éventuelle, fichiers
   * récents, emplacement du projet ouvert ou enregistré. */
  folder = $state<string | null>(desktop ? localStorage.getItem(FOLDER_KEY) : null);
  folderError = $state<string | null>(null);
  recent = $state<Recent[]>(desktop ? readRecent() : []);
  projectPath = $state<string | null>(null);

  /** Forme habillée par un motif (R-012) : mesures, nom, axe, messages. */
  form = $state.raw<FormInfo | null>(null);
  formName = $state('');
  formAxis = $state('z');
  formIssues = $state<Issue[]>([]);
  /** Forme demandée au moteur, et sa révision (chargée par `#syncOnce`). */
  #formReq: { kind: 'mesh'; bytes: Uint8Array; axis: string } | { kind: 'source'; json: string } | null = null;
  #formRev = 0;
  #formLoaded = 0;

  frame = $state.raw<FrameData | null>(null);
  computing = $state(false);
  /** Calcul au relâchement : le geste en cours ne recalcule plus. */
  deferred = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);

  #undo: Doc[] = [];
  #redo: Doc[] = [];
  #lastKey: string | null = null;
  #gesture = false;
  /** Premier calcul du geste en cours encore attendu. */
  #probe = false;
  #dirty = false;
  #saveTimer: ReturnType<typeof setTimeout> | undefined;
  /** Ce qui est chargé dans le moteur : identifiant du modèle, texte des profils. */
  #loaded = { model: '', modelText: '', printer: '', filament: '', setup: '', name: '' };
  /** Messages de la préparation refusée par le moteur. */
  #setupIssues: Issue[] = [];

  constructor() {
    const s = readSaved();
    this.doc = {
      name: s.name ?? '',
      model: s.model ?? '',
      printer: s.printer ?? 'prusa_mk4s',
      filament: s.filament ?? 'generic_pla',
      values: s.values ?? {},
      nozzles: s.nozzles ?? {},
      placement: { ...DEFAULT_PLACEMENT, ...s.placement },
      adhesion: s.adhesion ?? { type: 'none' },
    };
    this.engine.onReady = (v) => {
      this.version = v;
      this.status = 'ready';
      // Après une relance : le catalogue est déjà là, il suffit de tout recharger.
      if (this.catalog.length) void this.#sync();
      else void this.#start();
    };
    this.engine.onFailed = (e) => {
      if (e === 'restart') return;
      this.status = 'failed';
      this.engineError = e;
    };
    this.engine.onFrame = (f) => {
      this.frame = f;
      this.computing = false;
      if (this.#probe) {
        this.#probe = false;
        if (this.#gesture && f.ms > SLOW_MS) this.deferred = true;
      }
    };
    this.engine.onFrameError = () => (this.computing = false);
    desktop?.onFolder((u) => {
      if ('error' in u) this.folderError = u.error;
      else void this.#folderFiles(u.files);
    });
  }

  get modelId() {
    return this.doc.model;
  }

  get printerId() {
    return this.doc.printer;
  }

  get filamentId() {
    return this.doc.filament;
  }

  /** Buse choisie pour l'imprimante courante. */
  get nozzle(): NozzleSetup {
    return this.doc.nozzles[this.doc.printer] ?? {};
  }

  /** Préparation envoyée au moteur. */
  get setup(): Setup {
    return { nozzle: this.nozzle, placement: this.doc.placement, adhesion: this.doc.adhesion };
  }

  /** Valeurs modifiées du modèle affiché. */
  get current(): Values {
    return this.doc.values[this.doc.model] ?? {};
  }

  async #start() {
    const read = async (id: string, text: string) => {
      const r = JSON.parse(await this.engine.read(text)) as LoadResult<never>;
      return r.ok ? { id, info: r.model } : { id, issues: r.issues };
    };
    const folder = await this.#watch(this.folder);
    const [models] = await Promise.all([
      Promise.all([
        ...MODEL_FILES.map(async (f) => ({ ...(await read(f.id, f.text)), source: 'builtin' as const, text: f.text })),
        ...MOTIF_FILES.map(async (f) => ({ ...(await read(f.id, f.text)), source: 'builtin' as const, text: f.text })),
        ...this.#userFiles.map(async (f) => ({ ...(await read(f.id, f.text)), source: 'user' as const, file: f.file, text: f.text })),
        ...folder.map(async (f) => ({ ...(await read(folderId(f.path), f.text)), source: 'folder' as const, file: f.path, text: f.text })),
        ...(this.draft ? [read(DRAFT_ID, this.draft.text).then((r) => ({ ...r, source: 'draft' as const, text: this.draft!.text }))] : []),
      ]),
      this.#readProfiles(),
    ]);
    this.catalog = models;
    const d = this.doc;
    if (!this.catalog.some((f) => f.id === d.model)) d.model = MODEL_FILES[0]?.id ?? '';
    if (!this.printers.some((f) => f.id === d.printer)) d.printer = PRINTER_FILES[0]?.id ?? '';
    if (!this.filaments.some((f) => f.id === d.filament)) d.filament = FILAMENT_FILES[0]?.id ?? '';
    await this.#sync();
  }

  async #entry<T>(kind: ProfileKind, id: string, text: string, user?: UserProfile): Promise<ProfileEntry<T>> {
    const r = JSON.parse(await this.engine.readProfile(kind, text)) as LoadResult<T>;
    const issues = r.issues?.filter((i) => i.severity === 'error');
    return { id, source: user ? 'user' : 'builtin', text, profile: r.profile, issues: issues?.length ? issues : undefined, user };
  }

  /** Listes des imprimantes et des filaments : livrés, puis ceux de l'utilisateur. */
  async #readProfiles() {
    const list = <T>(kind: ProfileKind) =>
      Promise.all([
        ...BUILTIN[kind].map((f) => this.#entry<T>(kind, f.id, f.text)),
        ...this.#userProfiles.filter((u) => u.kind === kind).map((u) => this.#entry<T>(kind, u.id, u.text, u)),
      ]);
    const [printers, filaments] = await Promise.all([list<PrinterProfile>('printer'), list<FilamentProfile>('filament')]);
    this.printers = printers;
    this.filaments = filaments;
  }

  /** Texte TOML d'un profil (livré ou de l'utilisateur). */
  profileText(kind: ProfileKind, id: string): string | undefined {
    return BUILTIN[kind].find((f) => f.id === id)?.text ?? this.#userProfiles.find((u) => u.kind === kind && u.id === id)?.text;
  }

  async #load<T>(target: 'model' | 'printer' | 'filament', text: string | undefined): Promise<LoadResult<T> | null> {
    if (text === undefined) return null;
    return JSON.parse(await this.engine.load(target, text)) as LoadResult<T>;
  }

  /** Charge dans le moteur ce qui a changé (modèle, profils), puis calcule. */
  /** Les synchronisations se suivent, jamais en même temps (AUD-008) : l'état
   * du moteur est toujours celui d'un document entier. */
  #syncChain: Promise<void> = Promise.resolve();

  #sync(): Promise<void> {
    this.syncing++;
    this.#syncChain = this.#syncChain
      .then(() => this.#syncOnce())
      .catch(() => {
        /* panne du moteur : signalée par onFailed */
      })
      .finally(() => this.syncing--);
    return this.#syncChain;
  }

  /** Forme d'un motif : volume STL ou 3MF déposé, et son axe vertical. */
  async setFormFile(name: string, bytes: Uint8Array, axis = 'z') {
    this.#formReq = { kind: 'mesh', bytes, axis };
    this.formName = name;
    this.formAxis = axis;
    this.#formRev++;
    await this.#sync();
    return this.form;
  }

  /** Change l'axe vertical du volume chargé. */
  async setFormAxis(axis: string) {
    const r = this.#formReq;
    if (r?.kind !== 'mesh') return;
    await this.setFormFile(this.formName, r.bytes, axis);
  }

  /** Forme paramétrique (silhouette, section, torsion). */
  async setFormParam(p: ParamForm, name = '') {
    this.#formReq = { kind: 'source', json: JSON.stringify({ type: 'param', ...p }) };
    this.formName = name;
    this.#formRev++;
    await this.#sync();
    return this.form;
  }

  async clearForm() {
    this.#formReq = null;
    this.formName = '';
    this.#formRev++;
    await this.#sync();
  }

  /** Relance le moteur après une panne ; tout est rechargé. */
  restartEngine() {
    this.status = 'loading';
    this.engineError = '';
    this.#loaded = { model: '', modelText: '', printer: '', filament: '', setup: '', name: '' };
    this.#formLoaded = -1;
    this.engine.restart();
  }

  async #syncOnce() {
    const d = $state.snapshot(this.doc);
    const issues: Issue[] = [];
    const todo: Promise<void>[] = [];
    // Modèle comparé aussi par son texte : le brouillon de l'atelier change sans changer d'identifiant.
    const modelText = this.catalog.find((x) => x.id === d.model)?.text;
    if (d.model !== this.#loaded.model || modelText !== this.#loaded.modelText) {
      todo.push(
        this.#load<never>('model', modelText).then((m) => {
          this.model = m?.ok ? (m.model ?? null) : null;
          if (m && !m.ok) issues.push(...m.issues);
          this.#loaded.model = d.model;
          this.#loaded.modelText = modelText ?? '';
        }),
      );
    }
    // Profils comparés par leur texte : un profil modifié se recharge.
    const printerText = this.profileText('printer', d.printer);
    if (printerText === undefined) issues.push({ code: 'profile.not_found', severity: 'error', field: 'printer' });
    if (printerText !== undefined && printerText !== this.#loaded.printer) {
      todo.push(
        this.#load<PrinterProfile>('printer', printerText).then((p) => {
          this.printer = p?.ok ? (p.profile ?? null) : null;
          if (p && !p.ok) issues.push(...p.issues);
          this.#loaded.printer = printerText;
        }),
      );
    }
    const filamentText = this.profileText('filament', d.filament);
    if (filamentText === undefined) issues.push({ code: 'profile.not_found', severity: 'error', field: 'filament' });
    if (filamentText !== undefined && filamentText !== this.#loaded.filament) {
      todo.push(
        this.#load<FilamentProfile>('filament', filamentText).then((f) => {
          this.filament = f?.ok ? (f.profile ?? null) : null;
          if (f && !f.ok) issues.push(...f.issues);
          this.#loaded.filament = filamentText;
        }),
      );
    }
    if (todo.length || issues.length) {
      await Promise.all(todo);
      // Un profil dont le chargement échoue garde ses messages jusqu'au suivant.
      const kept = todo.length ? [] : this.loadIssues.filter((i) => !this.#setupIssues.includes(i) && i.code !== 'profile.not_found');
      this.loadIssues = [...kept, ...issues, ...this.#setupIssues];
    }
    if (this.#formRev !== this.#formLoaded) {
      const req = this.#formReq;
      this.#formLoaded = this.#formRev;
      if (!req) {
        await this.engine.clearForm();
        this.form = null;
        this.formIssues = [];
      } else {
        const r = JSON.parse(req.kind === 'mesh' ? await this.engine.setFormMesh(req.bytes, req.axis) : await this.engine.setFormSource(req.json)) as
          | { ok: true; form: FormInfo }
          | { ok: false; issues: Issue[] };
        this.form = r.ok ? r.form : null;
        this.formIssues = r.ok ? [] : r.issues;
      }
    }
    if (d.name !== this.#loaded.name) {
      this.#loaded.name = d.name;
      await this.engine.setName(d.name);
    }
    const setup = JSON.stringify($state.snapshot(this.setup));
    if (setup !== this.#loaded.setup) {
      const r = JSON.parse(await this.engine.setup(setup)) as { ok: boolean; issues?: Issue[] };
      this.#loaded.setup = setup;
      const kept = this.loadIssues.filter((i) => !this.#setupIssues.includes(i));
      this.#setupIssues = r.ok ? [] : (r.issues ?? []);
      this.loadIssues = [...kept, ...this.#setupIssues];
    }
    this.compute();
  }

  compute() {
    if (this.deferred) {
      this.#dirty = true;
      return;
    }
    this.computing = true;
    this.engine.compute(JSON.stringify(this.current));
  }

  #save() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => {
      write(DOC_KEY, $state.snapshot(this.doc));
    }, 400);
  }

  #snapshot(): Doc {
    return $state.snapshot(this.doc) as Doc;
  }

  #flags() {
    this.canUndo = this.#undo.length > 0;
    this.canRedo = this.#redo.length > 0;
  }

  /**
   * Modifie le document : une étape d'annulation, sauf pendant un geste ou
   * si `mergeKey` est celle de la modification précédente.
   */
  edit(fn: (d: Doc) => void, mergeKey?: string) {
    if (!this.#gesture && !(mergeKey && mergeKey === this.#lastKey)) {
      this.#undo.push(this.#snapshot());
      if (this.#undo.length > MAX_HISTORY) this.#undo.shift();
      this.#redo = [];
      this.#flags();
    }
    if (!this.#gesture) this.#lastKey = mergeKey ?? null;
    fn(this.doc);
    this.#save();
    void this.#sync();
  }

  /** Début d'un geste continu (défilement d'un libellé) : une seule étape. */
  begin() {
    this.#undo.push(this.#snapshot());
    if (this.#undo.length > MAX_HISTORY) this.#undo.shift();
    this.#redo = [];
    this.#flags();
    this.#gesture = true;
    this.#probe = true;
    this.#lastKey = null;
  }

  /** Fin du geste : calcule ce qui a été retenu pendant le relâchement. */
  end() {
    this.#gesture = false;
    this.#probe = false;
    if (this.deferred) {
      this.deferred = false;
      if (this.#dirty) {
        this.#dirty = false;
        this.compute();
      }
    }
  }

  #restore(d: Doc) {
    this.doc = d;
    this.#lastKey = null;
    this.#flags();
    this.#save();
    void this.#sync();
  }

  undo() {
    const d = this.#undo.pop();
    if (!d) return;
    this.#redo.push(this.#snapshot());
    this.#restore(d);
  }

  redo() {
    const d = this.#redo.pop();
    if (!d) return;
    this.#undo.push(this.#snapshot());
    this.#restore(d);
  }

  setValue(id: string, v: ParamValue) {
    this.edit((d) => {
      d.values[d.model] = { ...(d.values[d.model] ?? {}), [id]: v };
    }, `params.${id}`);
  }

  /** Revient aux valeurs du modèle : toutes, ou un paramètre. */
  reset(id?: string) {
    this.edit((d) => {
      const next = { ...(d.values[d.model] ?? {}) };
      if (id) delete next[id];
      d.values[d.model] = id ? next : {};
    });
  }

  /** Buse de l'imprimante courante (fusionne avec le choix précédent). */
  setNozzle(patch: NozzleSetup) {
    this.edit((d) => {
      const next = { ...(d.nozzles[d.printer] ?? {}), ...patch };
      for (const k of Object.keys(next) as (keyof NozzleSetup)[]) if (next[k] === undefined) delete next[k];
      d.nozzles = { ...d.nozzles, [d.printer]: next };
    });
  }

  /** Placement ; les modifications successives d'un même champ fusionnent. */
  setPlacement(patch: Partial<Placement>, key?: string) {
    this.edit((d) => {
      const next = { ...d.placement, ...patch };
      for (const k of ['x', 'y', 'spacing'] as const) if (next[k] === undefined) delete next[k];
      d.placement = next;
    }, key && `placement.${key}`);
  }

  setAdhesion(a: Adhesion, key?: string) {
    this.edit((d) => {
      d.adhesion = a;
    }, key && `adhesion.${key}`);
  }

  /** Nom du projet ; une saisie fait une étape d'annulation. */
  setName(name: string) {
    this.edit((d) => {
      d.name = name.trim();
    }, 'name');
  }

  /** Nouveau projet : sans titre, valeurs des modèles, placement et adhésion
   * par défaut ; modèle, profils et buses gardés. Annulable. */
  newProject() {
    this.edit((d) => {
      d.name = '';
      d.values = {};
      d.placement = DEFAULT_PLACEMENT;
      d.adhesion = { type: 'none' };
    });
  }

  /** Base des noms de fichiers : le nom du projet (minuscules, tirets), sinon le modèle. */
  get fileBase(): string {
    const slug = this.doc.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return slug || (this.doc.model.split('/').pop() ?? 'fabweave');
  }

  /** Projet `.fabweave.json` des valeurs courantes. */
  async saveProject(): Promise<{ ok: true; name: string; text: string } | { ok: false }> {
    try {
      await this.#syncChain;
      const text = await this.engine.project(JSON.stringify(this.current));
      return { ok: true, name: `${this.fileBase}.fabweave.json`, text };
    } catch {
      return { ok: false };
    }
  }

  /** Projet porté par un fichier (`.fabweave.json`, fin d'un G-code, `.gcode.3mf`). */
  async readProject(bytes: Uint8Array): Promise<{ ok: true; project: Project } | { ok: false; issues: Issue[] }> {
    return JSON.parse(await this.engine.readProject(bytes));
  }

  /**
   * Ouvre un projet en une étape d'annulation. Modèle et profils au même
   * texte qu'un existant sont repris ; sinon ajoutés (« Mes modèles », profils
   * de l'utilisateur, origine : le fichier du projet).
   */
  async openProject(p: Project, file: string): Promise<{ ok: true } | { ok: false; issues: Issue[] }> {
    // Profils d'abord : un profil illisible arrête tout, rien n'est ajouté.
    const found: Partial<Record<ProfileKind, string | { text: string; profile: AnyProfile }>> = {};
    for (const kind of ['printer', 'filament'] as const) {
      const text = p[kind];
      const same = BUILTIN[kind].find((f) => f.text === text)?.id ?? this.#userProfiles.find((u) => u.kind === kind && u.text === text)?.id;
      if (same) {
        found[kind] = same;
        continue;
      }
      const r = JSON.parse(await this.engine.readProfile(kind, text)) as LoadResult<AnyProfile>;
      if (!r.profile) return { ok: false, issues: r.issues ?? [] };
      found[kind] = { text, profile: r.profile };
    }
    let model = this.catalog.find((e) => e.text === p.model);
    if (!model) {
      const r = JSON.parse(await this.engine.read(p.model)) as LoadResult<never>;
      if (!r.ok || !r.model) return { ok: false, issues: r.issues ?? [] };
      // Nom de fichier libre d'après le nom du modèle : un modèle de
      // l'utilisateur au même nom mais à un autre texte n'est pas remplacé.
      const base = profileSlug(textOf(r.model.meta.name)) || 'model';
      let name = `${base}.weave`;
      for (let n = 2; this.catalog.some((e) => e.id === userId(name)); n++) name = `${base}-${n}.weave`;
      model = this.#addFile(name, p.model, { ok: true, model: r.model });
    }
    const ids = {} as Record<ProfileKind, string>;
    for (const kind of ['printer', 'filament'] as const) {
      const f = found[kind]!;
      if (typeof f === 'string') {
        ids[kind] = f;
        continue;
      }
      const info = kind === 'printer' ? (f.profile as PrinterProfile).printer : (f.profile as FilamentProfile).filament;
      ids[kind] = this.#freeId(kind, info.id || textOf(info.name));
      await this.#addUser({ id: ids[kind], kind, text: f.text, origin: { type: 'file', file }, initial: f.profile });
    }
    // Valeurs : seules celles qui diffèrent du modèle (chacune a son ↺).
    const defs = model.info?.params ?? {};
    const values: Values = {};
    for (const [k, v] of Object.entries(p.values)) if (k in defs && JSON.stringify(defs[k].default) !== JSON.stringify(v)) values[k] = v;
    const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;
    const id = model.id;
    // Forme d'un motif enregistrée dans le projet.
    if (p.form) {
      this.#formReq = { kind: 'source', json: JSON.stringify(p.form) };
      this.formName = file;
      this.formAxis = typeof p.form.axis === 'string' && p.form.axis ? p.form.axis : 'z';
      this.#formRev++;
    }
    this.edit((d) => {
      d.name = p.name;
      d.model = id;
      d.printer = ids.printer;
      d.filament = ids.filament;
      d.values = { ...d.values, [id]: values };
      d.nozzles = { ...d.nozzles, [ids.printer]: clean(p.setup.nozzle ?? {}) };
      d.placement = { ...DEFAULT_PLACEMENT, ...clean(p.setup.placement ?? {}) };
      d.adhesion = p.setup.adhesion ?? { type: 'none' };
    });
    return { ok: true };
  }

  select(kind: 'model' | 'printer' | 'filament', id: string) {
    this.edit((d) => {
      d[kind] = id;
    });
  }

  /** Vignettes manquantes (ou de l'autre thème), calculées une à une ;
   * un appel pendant le calcul relance un tour à la fin au lieu d'un second calcul. */
  async loadThumbs() {
    if (this.status !== 'ready' || !this.printer) return;
    if (this.#thumbRun) {
      this.#thumbAgain = true;
      return this.#thumbRun;
    }
    this.#thumbRun = (async () => {
      do {
        this.#thumbAgain = false;
        if (this.#thumbTheme !== theme.applied) {
          this.thumbs = {};
          this.#thumbTheme = theme.applied;
        }
        const printer = this.profileText('printer', this.doc.printer) ?? '';
        const filament = this.profileText('filament', this.doc.filament) ?? '';
        for (const e of this.catalog) {
          if (e.id in this.thumbs || !e.info || e.source === 'draft') continue;
          const pts = await this.engine.thumbnail(e.text, printer, filament);
          if (this.#thumbTheme !== theme.applied) break;
          this.thumbs = { ...this.thumbs, [e.id]: renderThumb(pts, THUMB) };
        }
      } while (this.#thumbAgain || this.#thumbTheme !== theme.applied);
    })().finally(() => (this.#thumbRun = null));
    return this.#thumbRun;
  }

  /** Surveille un dossier (bureau) ; rend ses modèles, vide en cas d'erreur (`folderError`). */
  async #watch(path: string | null): Promise<FolderFile[]> {
    if (!desktop || !path) return [];
    try {
      const files = await desktop.watchFolder(path);
      this.folderError = null;
      return files;
    } catch (e) {
      this.folderError = String(e);
      return [];
    }
  }

  /** Change le dossier de modèles surveillé (`null` : plus aucun). */
  async setFolder(path: string | null) {
    if (desktop && !path) await desktop.watchFolder(null);
    this.folder = path;
    if (path) write(FOLDER_KEY, path);
    else remove(FOLDER_KEY);
    await this.#folderFiles(await this.#watch(path));
  }

  /** Remplace les modèles du dossier ; ne relit que les textes changés. */
  async #folderFiles(files: FolderFile[]) {
    const old = new Map(this.catalog.filter((e) => e.source === 'folder').map((e) => [e.id, e]));
    const entries = await Promise.all(
      files.map(async (f): Promise<CatalogEntry> => {
        const id = folderId(f.path);
        const prev = old.get(id);
        if (prev && prev.text === f.text) return prev;
        const r = JSON.parse(await this.engine.read(f.text)) as LoadResult<never>;
        return r.ok ? { id, source: 'folder', file: f.path, text: f.text, info: r.model } : { id, source: 'folder', file: f.path, text: f.text, issues: r.issues };
      }),
    );
    const changed = new Set([...old.keys(), ...entries.map((e) => e.id)].filter((id) => old.get(id) !== entries.find((e) => e.id === id)));
    if (!changed.size) return;
    this.catalog = [...this.catalog.filter((e) => e.source !== 'folder'), ...entries];
    this.thumbs = Object.fromEntries(Object.entries(this.thumbs).filter(([id]) => !changed.has(id)));
    const d = this.doc;
    if (changed.has(d.model)) {
      // Modèle affiché modifié sur le disque : relu ; retiré : premier du catalogue.
      this.#loaded.model = '';
      if (!entries.some((e) => e.id === d.model)) d.model = MODEL_FILES[0]?.id ?? '';
      void this.#sync();
    }
    void this.loadThumbs();
  }

  /** Ajoute un fichier en tête des récents (bureau). */
  addRecent(path: string, name: string) {
    this.recent = [{ path, name }, ...this.recent.filter((r) => r.path !== path)].slice(0, MAX_RECENT);
    this.#saveRecent();
  }

  /** Retire un fichier des récents (introuvable), ou vide la liste. */
  forgetRecent(path?: string) {
    this.recent = path ? this.recent.filter((r) => r.path !== path) : [];
    this.#saveRecent();
  }

  #saveRecent() {
    write(RECENT_KEY, this.recent);
  }

  #saveUserFiles() {
    write(USER_KEY, this.#userFiles);
  }

  /**
   * Ajoute un modèle dans « Mes modèles » et l'affiche. Même nom de fichier
   * exact : mise à jour, l'ancien texte est rendu (`replaced`) pour l'annuler.
   */
  async openFile(file: string, text: string): Promise<CatalogEntry & { replaced?: { file: string; text: string } }> {
    const r = JSON.parse(await this.engine.read(text)) as LoadResult<never>;
    const old = this.#userFiles.find((f) => f.file === file && f.id === userId(file));
    const entry = this.#addFile(file, text, r, true);
    this.select('model', entry.id);
    return old && old.text !== text ? { ...entry, replaced: { file: old.file, text: old.text } } : entry;
  }

  /**
   * Ajoute un modèle lu dans « Mes modèles » (AUD-009) : un nom différent qui
   * donnerait le même identifiant (`a+b.weave`, `a b.weave`) reçoit un suffixe
   * (`-2`, `-3`…) ; seul le même nom exact remplace, et seulement si `update`.
   */
  #addFile(file: string, text: string, r: LoadResult<never>, update = false): CatalogEntry {
    const base = userId(file);
    const taken = (id: string) => this.#userFiles.some((f) => f.id === id) || this.catalog.some((e) => e.id === id);
    let id = base;
    const same = this.#userFiles.find((f) => f.id === base);
    if (!(update && same?.file === file)) {
      for (let n = 2; taken(id); n++) id = `${base}-${n}`;
    }
    const entry: CatalogEntry = r.ok ? { id, source: 'user', file, text, info: r.model } : { id, source: 'user', file, text, issues: r.issues };
    this.#userFiles = [...this.#userFiles.filter((f) => f.id !== id), { id, file, text }];
    this.#saveUserFiles();
    this.catalog = [...this.catalog.filter((e) => e.id !== id), entry];
    const { [id]: _, ...rest } = this.thumbs;
    this.thumbs = rest;
    // Forcer la relecture si c'est le modèle affiché (fichier modifié puis redéposé).
    if (this.#loaded.model === id) this.#loaded.model = '';
    void this.loadThumbs();
    return entry;
  }

  /**
   * Remplace le brouillon de l'atelier et l'affiche : mémorisé sur le poste,
   * relu et recalculé. `graph` : le graphe qui a écrit le texte (null : code
   * écrit à la main ; `undefined` : inchangé, détaché s'il y en avait un).
   */
  async setDraft(text: string, graph?: string | null) {
    const prev = this.draft;
    this.draft = graph === undefined ? { text, graph: prev?.graph ?? null, detached: !!prev?.graph } : { text, graph, detached: false };
    write(DRAFT_KEY, this.draft);
    const r = JSON.parse(await this.engine.read(text)) as LoadResult<never>;
    if (this.draft.text !== text) return;
    const entry: CatalogEntry = r.ok ? { id: DRAFT_ID, source: 'draft', text, info: r.model } : { id: DRAFT_ID, source: 'draft', text, issues: r.issues };
    this.catalog = [...this.catalog.filter((e) => e.id !== DRAFT_ID), entry];
    if (this.doc.model !== DRAFT_ID) this.select('model', DRAFT_ID);
    else void this.#sync();
  }

  /** Retire un modèle de « Mes modèles » ; rend de quoi le remettre (`openFile`). */
  removeFile(id: string): { file: string; text: string } | undefined {
    const removed = this.#userFiles.find((f) => f.id === id);
    this.#userFiles = this.#userFiles.filter((f) => f.id !== id);
    this.#saveUserFiles();
    this.catalog = this.catalog.filter((e) => e.id !== id);
    if (this.doc.model === id) this.select('model', MODEL_FILES[0]?.id ?? '');
    return removed && { file: removed.file, text: removed.text };
  }

  #saveProfiles() {
    write(PROFILES_KEY, this.#userProfiles);
  }

  /** Identifiant libre `user/<nom>` (suffixe -2, -3… si besoin). */
  #freeId(kind: ProfileKind, name: string): string {
    const base = `user/${profileSlug(name) || kind}`;
    const taken = (id: string) => !!this.profileText(kind, id);
    let id = base;
    for (let n = 2; taken(id); n++) id = `${base}-${n}`;
    return id;
  }

  /**
   * Enregistre un profil de l'utilisateur : nouveau (copie, import) ou
   * modifié (même identifiant). Contrôlé par le moteur ; refusé s'il a une
   * erreur. Le profil enregistré devient le profil choisi.
   */
  async saveProfile(
    kind: ProfileKind,
    profile: AnyProfile,
    opts: { id?: string; origin?: UserProfile['origin']; initial?: AnyProfile; select?: boolean } = {},
  ): Promise<{ ok: true; id: string } | { ok: false; issues: Issue[] }> {
    const p = $state.snapshot(profile) as AnyProfile;
    const info = kind === 'printer' ? (p as PrinterProfile).printer : (p as FilamentProfile).filament;
    const id = opts.id ?? this.#freeId(kind, textOf(info.name));
    info.id = id.replace(/^user\//, '');
    const r = JSON.parse(await this.engine.checkProfile(kind, JSON.stringify(p))) as { ok: boolean; issues: Issue[]; toml?: string };
    if (!r.ok || !r.toml) return { ok: false, issues: r.issues };
    const old = this.#userProfiles.find((u) => u.id === id && u.kind === kind);
    const user: UserProfile = {
      id,
      kind,
      text: r.toml,
      origin: opts.origin ?? old?.origin ?? { type: 'file', file: `${info.id}.toml` },
      initial: opts.initial ?? old?.initial ?? p,
    };
    this.#userProfiles = [...this.#userProfiles.filter((u) => !(u.id === id && u.kind === kind)), user];
    this.#saveProfiles();
    await this.#readProfiles();
    if (opts.select !== false && this.doc[kind] !== id) this.select(kind, id);
    else void this.#sync();
    return { ok: true, id };
  }

  /** Ajoute tel quel un profil de l'utilisateur (import, annulation d'une suppression). */
  async #addUser(user: UserProfile) {
    this.#userProfiles = [...this.#userProfiles.filter((u) => !(u.id === user.id && u.kind === user.kind)), user];
    this.#saveProfiles();
    await this.#readProfiles();
  }

  /** Retire un profil de l'utilisateur ; rend de quoi le remettre (`restoreProfile`). */
  async deleteProfile(kind: ProfileKind, id: string): Promise<UserProfile | undefined> {
    const removed = this.#userProfiles.find((u) => u.kind === kind && u.id === id);
    if (!removed) return undefined;
    this.#userProfiles = this.#userProfiles.filter((u) => u !== removed);
    this.#saveProfiles();
    await this.#readProfiles();
    if (this.doc[kind] === id) {
      // Retour au profil d'où il venait (copie, base de l'import), sinon au premier livré.
      const o = removed.origin;
      const from = o.type === 'copy' ? o.from : o.type === 'import' ? o.report.base : '';
      this.select(kind, this.profileText(kind, from) !== undefined ? from : (BUILTIN[kind][0]?.id ?? ''));
    }
    return removed;
  }

  async restoreProfile(user: UserProfile, select = true) {
    await this.#addUser(user);
    if (select) this.select(user.kind, user.id);
  }

  /**
   * Fichier de profil déposé ou ouvert : un profil FabWeave (`.toml`) est
   * ajouté tel quel ; un fichier de trancheur (`.ini`, `.json`) rend les
   * profils trouvés, à confirmer (`addImported`).
   */
  async readProfileFile(file: string, text: string): Promise<{ added: ProfileEntry<AnyProfile>[] } | { items: ImportedItem[] } | { issues: Issue[] }> {
    if (/\.toml$/i.test(file)) {
      const kind: ProfileKind | undefined = /format\s*=\s*"fabweave\.printer"/.test(text)
        ? 'printer'
        : /format\s*=\s*"fabweave\.filament"/.test(text)
          ? 'filament'
          : /^\s*\[printer\]/m.test(text)
            ? 'printer'
            : /^\s*\[filament\]/m.test(text)
              ? 'filament'
              : undefined;
      if (!kind) return { issues: [{ code: 'import.no_profile', severity: 'error' }] };
      const r = JSON.parse(await this.engine.readProfile(kind, text)) as LoadResult<AnyProfile>;
      if (!r.profile) return { issues: r.issues ?? [] };
      const info = kind === 'printer' ? (r.profile as PrinterProfile).printer : (r.profile as FilamentProfile).filament;
      const id = this.#freeId(kind, info.id || textOf(info.name));
      await this.#addUser({ id, kind, text, origin: { type: 'file', file }, initial: r.profile });
      this.select(kind, id);
      const entry = (kind === 'printer' ? this.printers : this.filaments).find((e) => e.id === id) as ProfileEntry<AnyProfile>;
      return { added: [entry] };
    }
    const bases = (kind: ProfileKind) => {
      // Profil choisi en premier : il sert de base s'il convient.
      const first = BUILTIN[kind].find((f) => f.id === this.doc[kind]);
      return [first, ...BUILTIN[kind].filter((f) => f !== first)].filter(Boolean).map((f) => f!.text);
    };
    const r = JSON.parse(await this.engine.importProfiles(text, JSON.stringify({ printers: bases('printer'), filaments: bases('filament') }))) as
      | { ok: true; profiles: ImportedItem[] }
      | { ok: false; issues: Issue[] };
    return r.ok ? { items: r.profiles } : { issues: r.issues };
  }

  /** Ajoute les profils importés choisis ; le dernier de chaque sorte devient le profil choisi. */
  async addImported(file: string, items: ImportedItem[]): Promise<string[]> {
    const ids: string[] = [];
    for (const it of items) {
      const info = it.kind === 'printer' ? (it.profile as PrinterProfile).printer : (it.profile as FilamentProfile).filament;
      const id = this.#freeId(it.kind, textOf(info.name));
      info.id = id.replace(/^user\//, '');
      // Texte du moteur, identifiant mis à jour (le profil peut avoir des
      // erreurs à corriger dans l'éditeur).
      const text = it.toml.replace(/^id = ".*"$/m, `id = "${info.id}"`);
      await this.#addUser({ id, kind: it.kind, text, origin: { type: 'import', file, report: it.report }, initial: it.profile });
      ids.push(id);
    }
    const last = (kind: ProfileKind) => [...items].reverse().findIndex((i) => i.kind === kind);
    this.edit((d) => {
      for (const kind of ['printer', 'filament'] as const) {
        const k = last(kind);
        if (k >= 0) d[kind] = ids[items.length - 1 - k];
      }
    });
    return ids;
  }

  /** Bibliothèque du poste (modèles et profils personnels), à garder ou à
   * transporter : `fabweave.library`, version 1. */
  exportLibrary(): { name: string; text: string } {
    const lib = {
      format: 'fabweave.library',
      version: 1,
      models: this.#userFiles.map(({ file, text }) => ({ file, text })),
      profiles: $state.snapshot(this.#userProfiles),
    };
    return { name: 'bibliotheque.fabweave-library.json', text: JSON.stringify(lib, null, 2) + '\n' };
  }

  /**
   * Relit une bibliothèque : ce qui existe déjà au même texte est sauté, le
   * reste ajouté sans jamais remplacer (suffixe en cas de nom pris).
   */
  async importLibrary(text: string): Promise<{ ok: true; models: number; profiles: number; skipped: number } | { ok: false }> {
    let lib: { format?: unknown; version?: unknown; models?: unknown; profiles?: unknown };
    try {
      lib = JSON.parse(text);
    } catch {
      return { ok: false };
    }
    if (lib?.format !== 'fabweave.library' || typeof lib.version !== 'number' || lib.version > 1) return { ok: false };
    const models = (Array.isArray(lib.models) ? lib.models : []).filter(hasStrings('file', 'text'));
    const profiles = (Array.isArray(lib.profiles) ? lib.profiles : []).filter(isUserProfile);
    let [m, p, skipped] = [0, 0, 0];
    for (const f of models) {
      if (this.#userFiles.some((u) => u.text === f.text)) {
        skipped++;
        continue;
      }
      const r = JSON.parse(await this.engine.read(f.text)) as LoadResult<never>;
      this.#addFile(f.file, f.text, r);
      m++;
    }
    for (const u of profiles) {
      if (this.profileText(u.kind, u.id) === u.text || this.#userProfiles.some((x) => x.kind === u.kind && x.text === u.text)) {
        skipped++;
        continue;
      }
      const id = this.profileText(u.kind, u.id) === undefined ? u.id : this.#freeId(u.kind, u.id.replace(/^user\//, ''));
      this.#userProfiles = [...this.#userProfiles, { ...u, id }];
      p++;
    }
    if (p) {
      this.#saveProfiles();
      await this.#readProfiles();
    }
    return { ok: true, models: m, profiles: p, skipped };
  }

  /** Profil en TOML pour l'export (`<identifiant>.toml`). */
  exportProfile(kind: ProfileKind, id: string): { name: string; text: string } | undefined {
    const text = this.profileText(kind, id);
    return text === undefined ? undefined : { name: `${id.replace(/^user\//, '')}.toml`, text };
  }

  /** Fichier à exporter pour les valeurs courantes (G-code, ou paquet
   * `.gcode.3mf` des Bambu Lab), ou les messages qui le bloquent. */
  async exportFile(format: ExportFormat): Promise<{ ok: true; data: string | Uint8Array } | { ok: false; issues: Issue[] }> {
    try {
      // Exporter l'état affiché : attendre les synchronisations en cours.
      await this.#syncChain;
      const values = JSON.stringify(this.current);
      return { ok: true, data: format === '3mf' ? await this.engine.gcode3mf(values) : await this.engine.gcode(values) };
    } catch (e) {
      try {
        return { ok: false, issues: JSON.parse((e as Error).message) as Issue[] };
      } catch {
        return { ok: false, issues: [{ code: 'export.failed', severity: 'error', detail: String(e) }] };
      }
    }
  }
}

export const store = new Store();
