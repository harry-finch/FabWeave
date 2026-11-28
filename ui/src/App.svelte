<script lang="ts">
  // Écran principal : à gauche le modèle (catalogue) et ses paramètres, au
  // centre la vue 3D du parcours, à droite la machine (imprimante, filament),
  // les mesures et les messages du moteur. Tout se recalcule à chaque
  // modification ; l'action principale exporte le G-code. Les profils se
  // modifient et s'importent depuis le menu « ⋯ » de leur liste, ou en
  // déposant un fichier (.toml, .ini de PrusaSlicer, .json de Bambu Studio
  // ou d'OrcaSlicer). Un projet s'enregistre (⌘S, .fabweave.json) et se
  // rouvre depuis ce fichier ou depuis un G-code exporté par FabWeave. Dans
  // l'application de bureau : dialogues natifs, ⌘S au même endroit, fichiers
  // récents et dossier de modèles surveillé.
  import { RotateCcw } from '@lucide/svelte';
  import AppBar from './components/AppBar.svelte';
  import StatusBar from './components/StatusBar.svelte';
  import Section from './components/Section.svelte';
  import Field from './components/Field.svelte';
  import Dialog from './components/Dialog.svelte';
  import Alerts from './components/Alerts.svelte';
  import ParamsPanel from './components/ParamsPanel.svelte';
  import Viewport from './components/Viewport.svelte';
  import CatalogPicker from './components/CatalogPicker.svelte';
  import NozzleFields from './components/NozzleFields.svelte';
  import PlatePanel from './components/PlatePanel.svelte';
  import ProfileMenu from './components/ProfileMenu.svelte';
  import ProfileEditor from './components/ProfileEditor.svelte';
  import ImportDialog from './components/ImportDialog.svelte';
  import AboutDialog from './components/AboutDialog.svelte';
  import FormPanel from './components/FormPanel.svelte';
  import Workshop from './components/Workshop.svelte';
  import { store, type ExportFormat, type ProfileEntry } from './lib/store.svelte';
  import { baseName, desktop } from './lib/desktop';
  import { persist } from './lib/storage.svelte';
  import { saveFile } from './lib/save';
  import { ui } from './lib/ui.svelte';
  import { i18n, labelled, t } from './lib/i18n.svelte';
  import { REPO } from './lib/app';
  import { text } from './lib/text';
  import { toAlerts } from './lib/issues';
  import { fmtDuration, fmtLength, lengthUnit, num, numTrim } from './lib/format';
  import { tip } from './lib/tip';
  import { issueText } from './lib/issues';
  import type { AnyProfile, ImportedItem, ProfileKind } from './lib/types';

  let viewport = $state<ReturnType<typeof Viewport>>();
  let about = $state(false);
  /** Atelier (R-015) : remplace le panneau du modèle par l'éditeur. */
  let workshop = $state(false);

  const report = $derived(store.frame?.report ?? null);
  const stats = $derived(report?.stats ?? null);
  const issues = $derived([...store.loadIssues, ...store.formIssues, ...(report?.issues ?? [])]);
  const alerts = $derived(toAlerts(issues, store.model));
  const blocked = $derived(issues.some((i) => i.severity === 'error'));
  // Pas d'export pendant un chargement ou un calcul : on exporte ce qu'on voit (AUD-008).
  const canExport = $derived(!!stats && !blocked && store.status === 'ready' && !store.syncing && !store.computing);
  const modified = $derived(Object.keys(store.current).length > 0);

  const currentEntry = $derived(store.catalog.find((e) => e.id === store.modelId));
  /** Buse montée (choix de l'utilisateur, sinon celle du profil). */
  const nozzleNow = $derived(store.nozzle.diameter ?? store.printer?.nozzle.diameter);

  // Ouverture d'un modèle : ⌘O, menu du catalogue, ou dépôt d'un fichier n'importe où.
  let fileInput = $state<HTMLInputElement>();
  let dragging = $state(false);
  let dragDepth = 0;

  // Profils : éditeur (copie d'un profil livré ou modification), import.
  let editing = $state<{ kind: ProfileKind; entry: ProfileEntry<AnyProfile>; copy: boolean } | null>(null);
  let importing = $state<{ file: string; items: ImportedItem[] } | null>(null);
  let profileInput = $state<HTMLInputElement>();
  const PROFILE_FILE = /\.(toml|ini|json)$/i;
  /** G-code et paquet Bambu Lab : le projet embarqué rouvre la préparation. */
  const EXPORT_FILE = /\.(gcode|gcode\.3mf)$/i;
  /** Volume à habiller par un motif (R-012) : STL, ou 3MF qui n'est pas un paquet G-code. */
  const FORM_FILE = /\.(stl|3mf)$/i;
  /** Le projet est à la fin du G-code : inutile de lire un gros fichier en entier. */
  const GCODE_TAIL = 8 * 1024 * 1024;

  /** Un `.json` est un projet s'il le dit dans son en-tête, sinon un profil de trancheur. */
  async function isProject(f: File) {
    return /\.fabweave\.json$/i.test(f.name) || /"format"\s*:\s*"fabweave\.project"/.test(await f.slice(0, 512).text());
  }

  /** Bibliothèque exportée (`fabweave.library`) : reconnue à son en-tête. */
  async function isLibrary(f: File) {
    return /"format"\s*:\s*"fabweave\.library"/.test(await f.slice(0, 512).text());
  }

  async function openFiles(files: FileList | File[] | null | undefined) {
    const list = [...(files ?? [])];
    const weave = list.filter((f) => /\.weave$/i.test(f.name));
    const projects: File[] = [];
    const profiles: File[] = [];
    const libraries: File[] = [];
    const volumes: File[] = [];
    for (const f of list) {
      if (/\.json$/i.test(f.name) && (await isLibrary(f))) libraries.push(f);
      else if (FORM_FILE.test(f.name) && !/\.gcode\.3mf$/i.test(f.name)) volumes.push(f);
      else if (EXPORT_FILE.test(f.name) || (/\.json$/i.test(f.name) && (await isProject(f)))) projects.push(f);
      else if (PROFILE_FILE.test(f.name)) profiles.push(f);
    }
    // Un volume : la forme que les motifs habillent ; un motif s'affiche s'il n'y en a pas.
    const volume = volumes.at(-1);
    if (volume) {
      const info = await store.setFormFile(volume.name, new Uint8Array(await volume.arrayBuffer()));
      if (info) {
        ui.toast(t('form.loaded', { name: volume.name }));
        if (!store.model?.meta.motif) store.select('model', 'motifs/ondulations');
      } else ui.toast(`${volume.name} : ${store.formIssues[0] ? issueText(store.formIssues[0], null) : t('file.openFailed')}`);
    }
    for (const f of libraries) {
      const r = await store.importLibrary(await f.text());
      ui.toast(r.ok ? t('library.imported', { models: r.models, profiles: r.profiles, skipped: r.skipped }) : t('library.invalid', { name: f.name }));
    }
    if (!weave.length && !profiles.length && !projects.length) {
      if (libraries.length || volumes.length) return;
      if (list.length) ui.toast(t('catalog.notWeave'));
      return;
    }
    // Un seul projet ouvert à la fois : le dernier déposé.
    const project = projects.at(-1);
    if (project) await openProject(project);
    for (const f of weave) {
      const entry = await store.openFile(f.name, await f.text());
      const back = entry.replaced;
      if (back) ui.toast(t('catalog.updated', { name: f.name }), { label: t('catalog.undo'), run: () => void store.openFile(back.file, back.text) });
      else ui.toast(entry.info ? t('catalog.opened', { name: f.name }) : t('catalog.openFailed', { name: f.name }));
    }
    for (const f of profiles) await openProfile(f);
  }

  /** Ouvre un projet (fichier sans emplacement connu : ⌘S demandera où l'enregistrer). */
  async function openProject(f: File): Promise<boolean> {
    const bytes = new Uint8Array(await (/\.gcode$/i.test(f.name) ? f.slice(Math.max(0, f.size - GCODE_TAIL)) : f).arrayBuffer());
    const read = await store.readProject(bytes);
    const r = read.ok ? await store.openProject(read.project, f.name) : read;
    if (r.ok) {
      store.projectPath = null;
      ui.toast(t('file.opened', { name: f.name }), { label: t('catalog.undo'), run: () => store.undo() });
    } else ui.toast(`${f.name} : ${r.issues[0] ? issueText(r.issues[0], null) : t('file.openFailed')}`);
    return r.ok;
  }

  /** Bureau : ouvre un fichier par son chemin (dialogue, fichiers récents). */
  async function openPath(path: string) {
    if (!desktop) return;
    const name = baseName(path);
    let bytes: Uint8Array;
    try {
      bytes = await desktop.readFile(path, /\.gcode$/i.test(name) ? GCODE_TAIL : undefined);
    } catch {
      store.forgetRecent(path);
      ui.toast(t('file.missing', { name }));
      return;
    }
    const f = new File([bytes as BlobPart], name);
    if (EXPORT_FILE.test(name) || (/\.json$/i.test(name) && (await isProject(f)))) {
      if (!(await openProject(f))) return;
      store.addRecent(path, name);
      // Seul un projet se réenregistre à sa place, jamais un G-code.
      if (/\.json$/i.test(name)) store.projectPath = path;
    } else await openFiles([f]);
  }

  async function open() {
    if (!desktop) return fileInput?.click();
    const path = await desktop.pickOpen();
    if (path) await openPath(path);
  }

  /** Enregistre le projet : au même endroit (bureau, ⌘S), ailleurs (`as`), ou en téléchargement (web). */
  async function saveProject(as = false) {
    const r = await store.saveProject();
    if (!r.ok) {
      ui.toast(t('file.saveFailed'));
      return;
    }
    if (!desktop) {
      const saved = await saveFile(r.name, r.text, 'application/json');
      if (saved.ok) ui.toast(t('file.saved', { name: saved.name }));
      else if ('error' in saved) ui.toast(saved.error);
      return;
    }
    const path = (!as && store.projectPath) || (await desktop.pickSave(r.name));
    if (!path) return;
    try {
      await desktop.writeFile(path, r.text);
    } catch (e) {
      ui.toast(`${baseName(path)} : ${String(e)}`);
      return;
    }
    store.projectPath = path;
    store.addRecent(path, baseName(path));
    ui.toast(t('file.saved', { name: baseName(path) }));
  }

  async function exportLibrary() {
    const lib = store.exportLibrary();
    const r = await saveFile(lib.name, lib.text, 'application/json');
    if (r.ok) ui.toast(t('library.exported', { name: r.name }));
    else if ('error' in r) ui.toast(r.error);
  }

  async function chooseFolder() {
    const path = await desktop?.pickFolder();
    if (!path) return;
    await store.setFolder(path);
    ui.toast(store.folderError ? t('file.folderFailed', { name: baseName(path) }) : t('file.folderWatched', { name: baseName(path) }));
  }

  function newProject() {
    store.projectPath = null;
    store.newProject();
    ui.toast(t('file.created'), { label: t('catalog.undo'), run: () => store.undo() });
  }

  async function openProfile(f: File) {
    const r = await store.readProfileFile(f.name, await f.text());
    if ('issues' in r) {
      ui.toast(`${f.name} : ${r.issues[0] ? issueText(r.issues[0], null) : t('imp.nothing')}`);
    } else if ('added' in r) {
      ui.toast(t('imp.added', { n: 1, name: f.name }));
    } else {
      importing = { file: f.name, items: r.items };
    }
  }

  function hasFiles(e: DragEvent) {
    return [...(e.dataTransfer?.types ?? [])].includes('Files');
  }

  /** Formats proposés : le paquet `.gcode.3mf` en premier pour une Bambu Lab
   * (lu par l'écran de l'imprimante), le G-code seul sinon. */
  const formats = $derived<{ id: ExportFormat; name: string; desc: string }[]>(
    store.printer?.printer.firmware === 'bambu'
      ? [
          { id: '3mf', name: t('export.bambu'), desc: t('export.bambuHint') },
          { id: 'gcode', name: t('export.gcode'), desc: t('export.gcodeHint') },
        ]
      : [{ id: 'gcode', name: t('export.gcode'), desc: t('export.gcodeHint') }],
  );

  async function exportGcode(format: ExportFormat) {
    const r = await store.exportFile(format);
    if (!r.ok) {
      ui.toast(t('export.blocked'));
      return;
    }
    const name = `${store.fileBase}_${store.printer?.printer.id ?? 'printer'}_${store.filament?.filament.type ?? 'filament'}.${format === '3mf' ? 'gcode.3mf' : 'gcode'}`;
    const saved = await saveFile(name, r.data, format === '3mf' ? 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml' : 'text/plain');
    if (saved.ok) ui.toast(t('export.done', { name: saved.name }));
    else if ('error' in saved) ui.toast(saved.error);
  }

  /** Bureau : un lien externe (guide, dépôt, source) s'ouvre dans le navigateur du système. */
  function linkClick(e: MouseEvent) {
    const a = (e.target as HTMLElement | null)?.closest?.('a[href^="https://"]') as HTMLAnchorElement | null;
    if (!desktop || !a) return;
    e.preventDefault();
    void desktop.openLink(a.href).catch((err) => ui.toast(String(err)));
  }

  function keydown(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    if (ui.help) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      void open();
      return;
    }
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void saveProject(e.shiftKey && !!desktop);
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
      return;
    }
    if (mod || e.altKey) return;
    if (e.key === '?') ui.help = true;
    if (e.key === 'f' || e.key === 'F') viewport?.refit();
  }

  /** Dimensions « L × l × h » dans l'unité d'affichage. */
  const dims = (v: number[], mmDecimals: number) => `${v.map((x) => fmtLength(x, ui.units, mmDecimals)).join(' × ')} ${lengthUnit(ui.units)}`;
</script>

<svelte:window
  onkeydown={keydown}
  onclick={linkClick}
  ondragenter={(e) => {
    if (!hasFiles(e)) return;
    dragDepth++;
    dragging = true;
  }}
  ondragleave={() => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dragging = false;
  }}
  ondragover={(e) => {
    if (hasFiles(e)) e.preventDefault();
  }}
  ondrop={(e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dragging = false;
    void openFiles(e.dataTransfer?.files);
  }}
/>

<input
  bind:this={profileInput}
  class="sr-only"
  type="file"
  accept=".toml,.ini,.json"
  tabindex="-1"
  aria-hidden="true"
  onchange={(e) => {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) void openProfile(f);
    (e.currentTarget as HTMLInputElement).value = '';
  }}
/>

<input
  bind:this={fileInput}
  class="sr-only"
  type="file"
  accept=".weave,.json,.gcode,.3mf,.stl"
  multiple
  tabindex="-1"
  aria-hidden="true"
  onchange={(e) => {
    void openFiles((e.currentTarget as HTMLInputElement).files);
    (e.currentTarget as HTMLInputElement).value = '';
  }}
/>

{#if dragging}
  <div class="drop" aria-live="polite"><p>{t('catalog.dropHere')}</p></div>
{/if}

<div class="app">
  <AppBar
    onexport={exportGcode}
    {canExport}
    {formats}
    name={store.doc.name}
    onrename={(n) => store.setName(n)}
    onnew={newProject}
    onopen={() => void open()}
    onsave={(as) => void saveProject(as)}
    desktop={!!desktop}
    recent={store.recent}
    onrecent={(path) => void openPath(path)}
    onforget={() => store.forgetRecent()}
    folder={store.folder}
    onfolder={() => void chooseFolder()}
    onunwatch={() => void store.setFolder(null)}
    onexportlib={exportLibrary}
    onimportlib={() => fileInput?.click()}
    onabout={() => (about = true)}
    {workshop}
    onworkshop={() => (workshop = !workshop)}
  />
  {#if store.status === 'failed'}
    <div class="banner" role="alert">
      <span use:tip={store.engineError}>{t('engine.failed')}</span>
      <button class="btn" type="button" onclick={() => store.restartEngine()}>{t('engine.restart')}</button>
    </div>
  {/if}
  {#if persist.failed || persist.setAside.length}
    <div class="banner" role="alert">
      <span>{persist.failed ? t('library.unsaved') : t('library.setAside')}</span>
      <button class="btn" type="button" onclick={exportLibrary}>{t('library.export')}</button>
    </div>
  {/if}
  <div class="main" class:workshop>
    {#if workshop}
      <aside class="panel left wide" aria-label={t('workshop.title')}>
        <Workshop />
      </aside>
    {:else}
    <aside class="panel left">
      <Section id="model" title={t('model.section')} step={1}>
        {#if store.catalog.length === 0 && store.status === 'ready'}
          <p class="note">{t('model.none')}</p>
        {:else}
          <CatalogPicker onopen={() => void open()} />
        {/if}
        {#if store.model}
          {@const meta = store.model.meta}
          {#if meta.description}<p class="note">{text(meta.description)}</p>{/if}
          {#if meta.tags.length}
            <div class="tags">{#each meta.tags as tag (tag)}<span class="chip">{tag}</span>{/each}</div>
          {/if}
          <dl class="metrics sheet">
            {#if meta.recommended_nozzle.length}
              <dt>{t('model.nozzles')}</dt>
              <dd class="tabular" class:warn={nozzleNow !== undefined && !meta.recommended_nozzle.some((d) => Math.abs(d - nozzleNow) < 1e-6)}>
                {meta.recommended_nozzle.map((d) => numTrim(d, 2)).join(' · ')} mm
              </dd>
            {/if}
            {#if currentEntry?.source === 'user'}
              <dt>{t('model.file')}</dt>
              <dd>{currentEntry.file}</dd>
            {/if}
          </dl>
          {#if meta.author}<p class="credit">{labelled(t('model.author'), meta.author)}</p>{/if}
          {#if meta.source}
            <p class="credit"><a href={meta.source} target="_blank" rel="noreferrer">{t('model.source')}</a>{meta.license ? ` · ${meta.license}` : ''}</p>
          {/if}
        {/if}
      </Section>
      {#if store.model?.meta.motif || store.form}
        <Section id="form" title={t('form.section_title')}>
          <FormPanel onopen={() => void open()} />
        </Section>
      {/if}
      {#if store.model}
        <Section id="params" title={t('model.params')} step={2}>
          {#snippet actions()}
            <button class="btn quiet icon" type="button" disabled={!modified} aria-label={t('model.reset')} use:tip={t('model.reset')} onclick={() => store.reset()}>
              <RotateCcw size={14} />
            </button>
          {/snippet}
          <ParamsPanel
            params={store.model.params}
            values={store.current}
            {issues}
            onchange={(id, v) => store.setValue(id, v)}
            onreset={(id) => store.reset(id)}
            onbegin={() => store.begin()}
            onend={() => store.end()}
          />
        </Section>
      {/if}
    </aside>
    {/if}

    <main class="workspace">
      <Viewport bind:this={viewport} frame={store.frame} printer={store.printer} fitKey={store.modelId} ghost={store.model?.meta.motif && store.form ? { rings: store.form.rings, n: store.form.ring_points } : null} />
    </main>

    <aside class="panel right">
      <Section id="machine" title={t('machine.section')} step={3}>
        <Field label={t('machine.printer')}>
          <select class="input select" value={store.printerId} onchange={(e) => store.select('printer', (e.currentTarget as HTMLSelectElement).value)}>
            {#each [false, true] as mine (mine)}
              {@const list = store.printers.filter((p) => (p.source === 'user') === mine)}
              {#if list.length}
                <optgroup label={mine ? t('pm.mine') : t('pm.builtin')}>
                  {#each list as p (p.id)}<option value={p.id}>{p.profile ? text(p.profile.printer.name) : p.id}{p.issues ? ` — ${t('pm.toFix')}` : ''}</option>{/each}
                </optgroup>
              {/if}
            {/each}
          </select>
          <span class="menu"><ProfileMenu kind="printer" onedit={(entry, copy) => (editing = { kind: 'printer', entry, copy })} onimport={() => profileInput?.click()} /></span>
        </Field>
        {#if store.printer}<NozzleFields printer={store.printer} />{/if}
        <Field label={t('machine.filament')}>
          <select class="input select" value={store.filamentId} onchange={(e) => store.select('filament', (e.currentTarget as HTMLSelectElement).value)}>
            {#each [false, true] as mine (mine)}
              {@const list = store.filaments.filter((f) => (f.source === 'user') === mine)}
              {#if list.length}
                <optgroup label={mine ? t('pm.mine') : t('pm.builtin')}>
                  {#each list as f (f.id)}<option value={f.id}>{f.profile ? text(f.profile.filament.name) : f.id}{f.issues ? ` — ${t('pm.toFix')}` : ''}</option>{/each}
                </optgroup>
              {/if}
            {/each}
          </select>
          <span class="menu"><ProfileMenu kind="filament" onedit={(entry, copy) => (editing = { kind: 'filament', entry, copy })} onimport={() => profileInput?.click()} /></span>
        </Field>
        {#if store.printer}
          <dl class="metrics">
            {#if report?.nozzle}
              <dt>{t('nozzle.layers')}</dt>
              <dd class="tabular">{numTrim(report.nozzle.layer_height, 3)} mm · {t('nozzle.first')} {numTrim(report.nozzle.first_layer_height, 3)} mm</dd>
              <dt><span use:tip={t('nozzle.maxFlowHint')}>{t('nozzle.maxFlow')}</span></dt>
              <dd class="tabular">{num(report.nozzle.max_volumetric, 1)} mm³/s</dd>
            {/if}
            <dt>{t('machine.bed')}</dt>
            <dd class="tabular">{dims([store.printer.bed.size[0], store.printer.bed.size[1], store.printer.bed.max_height], 0)}</dd>
          </dl>
        {/if}
      </Section>
      {#if store.printer}
        <Section id="plate" title={t('plate.section')} step={4}>
          <PlatePanel printer={store.printer} />
        </Section>
      {/if}
      <Section id="metrics" title={t('metrics.section')}>
        <dl class="metrics">
          <dt><span use:tip={t('metrics.timeHint')}>{t('metrics.time')}</span></dt>
          <dd class="strong tabular">{fmtDuration(stats?.time)}</dd>
          <dt>{t('metrics.filament')}</dt>
          <dd class="tabular">{stats ? `${num(stats.filament_length / 1000, 2)} m · ${num(stats.filament_mass, 1)} g` : '—'}</dd>
          <dt>{t('metrics.size')}</dt>
          <dd class="tabular">{stats ? dims([stats.bounds.max[0] - stats.bounds.min[0], stats.bounds.max[1] - stats.bounds.min[1], stats.bounds.max[2]], 1) : '—'}</dd>
          <dt><span use:tip={t('metrics.printLengthHint')}>{t('metrics.printLength')}</span></dt>
          <dd class="tabular">{stats ? `${num(stats.print_length / 1000, 1)} m` : '—'}</dd>
          <dt><span use:tip={t('metrics.maxFlowHint')}>{t('metrics.maxFlow')}</span></dt>
          <dd class="tabular">{stats ? `${num(stats.max_flow, 1)} mm³/s` : '—'}</dd>
          <dt>{t('metrics.points')}</dt>
          <dd class="tabular">{report ? num(report.points) : '—'}</dd>
          <dt>{t('metrics.retractions')}</dt>
          <dd class="tabular">{stats ? num(stats.retractions) : '—'}</dd>
          {#if stats?.blobs}
            <dt>{t('metrics.blobs')}</dt>
            <dd class="tabular">{num(stats.blobs)}</dd>
          {/if}
          {#if stats?.pauses}
            <dt><span use:tip={t('metrics.pausesHint')}>{t('metrics.pauses')}</span></dt>
            <dd class="tabular">{num(stats.pauses)}</dd>
          {/if}
        </dl>
      </Section>
      <Section id="issues" title={t('issues.section')}>
        {#if alerts.length}
          <Alerts {alerts} />
        {:else}
          <p class="note">{t('issues.none')}</p>
        {/if}
      </Section>
    </aside>
  </div>
  <StatusBar state={store.status} version={store.version}>
    {#if store.status === 'ready'}
      <span class="sep"></span>
      {#if store.deferred}
        <span class="deferred">{t('status.deferred')}</span>
      {:else}
        <span class="tabular">{store.computing ? t('status.computing') : store.frame ? t('status.computed', { ms: num(store.frame.ms) }) : ''}</span>
      {/if}
    {/if}
    {#snippet right()}
      {#if store.printer && store.filament}
        <span>{text(store.printer.printer.name)} · {text(store.filament.filament.name)}</span>
      {/if}
    {/snippet}
  </StatusBar>
</div>

{#if editing}
  <ProfileEditor kind={editing.kind} entry={editing.entry} copy={editing.copy} onclose={() => (editing = null)} />
{/if}

{#if importing}
  <ImportDialog file={importing.file} items={importing.items} onclose={() => (importing = null)} />
{/if}

{#if about}
  <AboutDialog version={store.version} onclose={() => (about = false)} />
{/if}

{#if ui.help}
  <Dialog title={t('help.title')} onclose={() => (ui.help = false)}>
    <ol class="steps">
      <li>{t('help.steps.one')}</li>
      <li>{t('help.steps.two')}</li>
      <li>{t('help.steps.three')}</li>
      <li>{t('help.steps.four')}</li>
    </ol>
    <h3>{t('help.shortcuts')}</h3>
    <dl class="keys">
      <dt><kbd>?</kbd></dt>
      <dd>{t('help.keys.help')}</dd>
      <dt><kbd>F</kbd></dt>
      <dd>{t('help.keys.fit')}</dd>
      <dt><kbd>⌘O</kbd></dt>
      <dd>{t('help.keys.open')}</dd>
      <dt><kbd>⌘S</kbd></dt>
      <dd>{t('help.keys.save')}</dd>
      {#if desktop}
        <dt><kbd>⇧⌘S</kbd></dt>
        <dd>{t('help.keys.saveAs')}</dd>
      {/if}
      <dt><kbd>⌘Z / ⇧⌘Z</kbd></dt>
      <dd>{t('help.keys.undo')}</dd>
      <dt><kbd>🖱</kbd></dt>
      <dd>{t('help.keys.orbit')}</dd>
    </dl>
    <p class="about-link">
      <a class="btn" href={`${REPO}/tree/main/docs/guide/${i18n.locale}`} target="_blank" rel="noreferrer">{t('help.guide')}</a>
      <button class="btn" type="button" onclick={() => { ui.help = false; about = true; }}>{t('about.open')}</button>
    </p>
  </Dialog>
{/if}

<div class="toasts" aria-live="polite">
  {#each ui.toasts as toast (toast.id)}
    <div class="toast">
      {toast.text}
      {#if toast.action}<button class="toast-action" type="button" onclick={toast.action.run}>{toast.action.label}</button>{/if}
    </div>
  {/each}
</div>

<style>
  .app {
    display: grid;
    grid-template-rows: auto 1fr auto;
    height: 100vh;
    min-width: 0;
  }

  .main {
    display: grid;
    grid-template-columns: 296px minmax(0, 1fr) 296px;
    min-height: 0;
  }

  @media (max-width: 1100px) {
    .main {
      grid-template-columns: 264px minmax(0, 1fr) 264px;
    }
  }

  .main.workshop {
    grid-template-columns: minmax(460px, 46%) minmax(0, 1fr) 296px;
  }

  .wide {
    overflow: hidden;
  }

  .panel {
    background: var(--bg-panel);
    overflow-y: auto;
    min-height: 0;
  }

  .left {
    border-right: 1px solid var(--border);
  }

  .right {
    border-left: 1px solid var(--border);
  }

  .workspace {
    min-width: 0;
    min-height: 0;
    background: var(--bg-workspace);
  }

  .select {
    width: 100%;
    min-width: 0;
  }

  .menu {
    flex: none;
    width: var(--control-h);
  }

  .deferred {
    color: var(--warning);
  }

  /* Bandeau persistant : données du poste non enregistrées ou mises de côté. */
  .banner {
    display: flex;
    align-items: center;
    gap: var(--s3);
    padding: 6px var(--s3);
    background: var(--warning-tint);
    border-bottom: 1px solid var(--border);
    color: var(--warning);
    font-size: var(--fs-sm);
  }

  .banner span {
    flex: 1;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .chip {
    padding: 1px 6px;
    border-radius: 3px;
    background: var(--neutral-tint);
    color: var(--text-secondary);
    font-size: var(--fs-xs);
  }

  .sheet dd.warn {
    color: var(--warning);
  }

  /* Voile de dépôt : plein écran, bord pointillé bleu, une phrase. */
  .drop {
    position: fixed;
    inset: 0;
    z-index: 800;
    display: grid;
    place-items: center;
    background: var(--backdrop);
    border: 2px dashed var(--accent);
    pointer-events: none;
  }

  .drop p {
    margin: 0;
    padding: 10px 16px;
    border-radius: var(--radius-lg);
    background: var(--bg-elevated);
    color: var(--text-primary);
    font-size: var(--fs-lg);
  }

  .credit {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-xs);
  }

  .steps {
    margin: 0 0 var(--s3);
    padding-left: var(--s4);
    color: var(--text-secondary);
  }

  .about-link {
    display: flex;
    gap: var(--s2);
    margin: var(--s3) 0 0;
  }

  .keys {
    display: grid;
    grid-template-columns: 60px 1fr;
    gap: 6px var(--s3);
    margin: 0;
  }

  .keys dd {
    margin: 0;
  }

  kbd {
    display: inline-block;
    padding: 1px 6px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    background: var(--bg-control);
    font: 500 var(--fs-sm) var(--font);
    color: var(--text-primary);
  }

  .toasts {
    position: fixed;
    bottom: 36px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 900;
    pointer-events: none;
  }

  .toast {
    padding: 8px 14px;
    border-radius: var(--radius-lg);
    background: var(--tooltip-bg);
    color: var(--tooltip-text);
    font-size: var(--fs-sm);
    box-shadow: var(--shadow-pop);
    animation: rise 160ms ease-out;
  }

  .toast-action {
    margin-left: 10px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--tooltip-text);
    font: 600 var(--fs-sm) var(--font);
    text-decoration: underline;
    text-underline-offset: 2px;
    pointer-events: auto;
    cursor: pointer;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
</style>
