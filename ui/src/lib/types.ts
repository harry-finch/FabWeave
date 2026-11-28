// Types du modèle, des profils et du rapport, calqués sur `fabweave-core`
// (sérialisation serde). Millimètres, secondes ; repère de la machine pour
// les positions du parcours.

/** Texte d'un modèle : chaîne, ou table par langue. */
export type Text = string | Record<string, string>;

export type ParamDef = {
  label: Text;
  unit?: string;
  help?: Text;
  advanced: boolean;
} & (
  | { type: 'float'; default: number; min: number; max: number; step?: number }
  | { type: 'int'; default: number; min: number; max: number; step?: number }
  | { type: 'bool'; default: boolean }
  | { type: 'choice'; default: string; options: { value: string; label?: Text }[] }
  | {
      type: 'image';
      /** Texte SVG, ou PNG en `data:image/png;base64,…` ; vide : aucun dessin. */
      default: string;
      /** Plus grand côté du dessin (mm). */
      size: number;
      threshold: number;
    }
  | {
      type: 'curve';
      /** Points `[rayon, hauteur]` en mm. */
      default: [number, number][];
      min: [number, number];
      max: [number, number];
      /** Nombre de points minimal et maximal. */
      points: [number, number];
      smooth: boolean;
      presets?: { name: Text; points: [number, number][] }[];
    }
);

export interface ModelMeta {
  name: Text;
  category: Text;
  description?: Text;
  author?: string;
  tags: string[];
  source?: string;
  license?: string;
  recommended_nozzle: number[];
  /** Adhésion conseillée par le modèle (l'utilisateur choisit). */
  recommended_adhesion?: 'none' | 'brim' | 'raft';
  /** Modèle d'étalonnage (réglages d'essai, ADR-0007). */
  calibration?: boolean;
  /** Motif (R-012) : habille une forme importée ou paramétrique. */
  motif?: boolean;
}

export interface ModelInfo {
  meta: ModelMeta;
  params: Record<string, ParamDef>;
}

export type ParamValue = number | boolean | string | [number, number][];
export type Values = Record<string, ParamValue>;

export interface Issue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  field?: string;
  value?: number;
  count?: number;
  line?: number;
  column?: number;
  detail?: string;
  /** Texte écrit par l'auteur du modèle (`warn`, `fail`). */
  text?: Text;
  /** Nom de l'élément du profil en cause (zone exclue du plateau). */
  name?: Text;
}

export interface Zone {
  name: Text;
  min: [number, number];
  max: [number, number];
}

export type Firmware = 'prusa' | 'marlin' | 'klipper' | 'bambu';

export interface NozzleLayers {
  diameter: number;
  layer_height: number;
  first_layer_height?: number;
}

export interface NozzleFlow {
  diameter?: number;
  high_flow?: boolean;
  max_volumetric: number;
}

/** Profil imprimante (`fabweave_core::profile::PrinterProfile`), complet pour l'éditeur. */
export interface PrinterProfile {
  format?: string;
  version?: number;
  printer: { id: string; name: Text; model: string; firmware: Firmware; source?: string; review?: string[] };
  bed: { size: [number, number]; max_height: number; origin: 'corner' | 'center'; shape?: 'rectangle' | 'circle'; plate?: string; exclude?: Zone[] };
  nozzle: {
    diameter: number;
    high_flow?: boolean;
    abrasive?: boolean;
    cone_angle?: number;
    cone_height?: number;
    choices?: number[];
    high_flow_available?: boolean;
    abrasive_available?: boolean;
    clearance_radius?: number;
    clearance_height?: number;
  };
  limits: {
    max_print_speed: number;
    travel_speed: number;
    max_z_speed: number;
    acceleration?: number;
    travel_acceleration?: number;
    first_layer_acceleration?: number;
    jerk?: number;
    max_nozzle_temperature?: number;
    max_bed_temperature?: number;
  };
  layers: { layer_height: number; first_layer_height: number; by_nozzle?: NozzleLayers[] };
  gcode: { thumbnails?: string[]; start: string; end: string };
}

/** Profil filament (`fabweave_core::profile::FilamentProfile`). */
export interface FilamentProfile {
  format?: string;
  version?: number;
  filament: { id: string; name: Text; type: string; diameter: number; density: number; flow_multiplier: number; pressure_advance: number; abrasive: boolean; bridge_flow?: number; overhang_flow?: number };
  temperature: { first_layer: number; nozzle: number; bed_first_layer: number; bed: number; probe: number; idle?: number | null; chamber: number; chamber_min?: number };
  speed: { nominal: number; first_layer: number; max_volumetric: number; by_nozzle?: NozzleFlow[] };
  cooling: { fan: number; first_layer_fan: number; bridge_fan: number };
  retraction: { length: number; speed: number; z_hop: number; min_travel: number };
}

export type ProfileKind = 'printer' | 'filament';
export type AnyProfile = PrinterProfile | FilamentProfile;

/** Rapport d'import d'un profil de trancheur (`fabweave_core::import::Report`). */
export interface ImportReport {
  slicer: string;
  name: string;
  inherits?: string;
  base: string;
  taken: { field: string; key: string; value: string }[];
  missing: { field: string; fallback: 'base' | 'empty' | 'estimated' }[];
  ignored: string[];
  ignored_gcode: string[];
  untranslated: { field: string; line: number; text: string; reason: string }[];
  constants: { field: string; name: string; value: string }[];
}

/** Profil trouvé dans un fichier de trancheur. */
export interface ImportedItem {
  kind: ProfileKind;
  profile: AnyProfile;
  report: ImportReport;
  toml: string;
  issues: Issue[];
}

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface Stats {
  points: number;
  print_moves: number;
  travel_moves: number;
  retractions: number;
  /** Gouttes (extrusion à l'arrêt) et pauses de l'imprimante. */
  blobs: number;
  pauses: number;
  skipped: number;
  print_length: number;
  travel_length: number;
  time: number;
  filament_length: number;
  filament_volume: number;
  filament_mass: number;
  max_flow: number;
  max_requested_flow: number;
  max_speed: number;
  bounds: Bounds;
  first_layer_bounds: Bounds;
  limited: { first_layer: number; machine: number; flow: number; z_axis: number };
}

export interface Note {
  x: number;
  y: number;
  z: number;
  text: Text;
}

/** Préparation de l'impression (`fabweave_core::setup::Setup`). */
export interface NozzleSetup {
  diameter?: number;
  high_flow?: boolean;
  abrasive?: boolean;
}

export interface Placement {
  x?: number;
  y?: number;
  rotation: number;
  copies: [number, number];
  spacing?: number;
}

export type Adhesion =
  | { type: 'none' }
  | { type: 'brim'; width: number; gap: number }
  | { type: 'raft'; layers: number; gap: number; margin: number };

export interface Setup {
  nozzle: NozzleSetup;
  placement: Placement;
  adhesion: Adhesion;
}

/** Forme chargée pour un motif (R-012) : mesures et contours de l'aperçu. */
export interface FormInfo {
  kind: 'mesh' | 'param';
  /** Lecture et tranchage d'un volume (ms, dans le moteur). */
  ms?: number;
  height: number;
  size: [number, number];
  max_overhang: number;
  rings: number[];
  ring_points: number;
}

/** Forme paramétrique (`fabweave_core::form::ParamForm`). */
export interface ParamForm {
  profile: [number, number][];
  smooth?: boolean;
  section: string;
  sides: number;
  depth: number;
  twist: number;
}

/** Projet (`fabweave_core::project::Project`) : modèle et profils recopiés. */
export interface Project {
  format: string;
  version: number;
  name: string;
  /** Source du `.weave`. */
  model: string;
  /** Valeurs de tous les paramètres. */
  values: Values;
  /** Profils en TOML. */
  printer: string;
  filament: string;
  /** Préparation ; les champs absents valent `null`. */
  setup: Setup;
  /** Forme d'un motif (`FormSource` : `{ type: 'mesh', data, axis }` ou `{ type: 'param', … }`). */
  form?: { type: string; [k: string]: unknown };
}

/** Buse montée et ce qu'elle change (profils effectifs). */
export interface NozzleReport {
  diameter: number;
  high_flow: boolean;
  abrasive: boolean;
  layer_height: number;
  first_layer_height: number;
  max_volumetric: number;
}

export interface Report {
  notes: Note[];
  nozzle: NozzleReport | null;
  params: Values;
  stats: Stats | null;
  offset: [number, number, number] | null;
  first_layer_top: number | null;
  points: number;
  issues: Issue[];
  log: string[];
}

/** Parcours calculé, transféré par le worker. */
export interface FrameData {
  positions: Float32Array;
  /** 0 déplacement, 1 impression, 2 pont, 3 goutte, 4 essuyage, 5 pause. */
  kinds: Uint8Array;
  speeds: Float32Array;
  /** Largeur du boudin (mm), diamètre d'une goutte, 0 pour un déplacement. */
  widths: Float32Array;
  /** Hauteur du boudin (mm), 0 pour un mouvement qui ne dépose rien. */
  heights: Float32Array;
  /** Débit volumétrique obtenu (mm³/s) et ventilateur (%) de chaque mouvement. */
  flows: Float32Array;
  fans: Uint8Array;
  /** 1 : mouvement imprimé hors du volume ou dans une zone exclue. */
  outside: Uint8Array;
  /** Vitesse demandée par le modèle (mm/s) ; plafond qui l'a limitée (0 aucun,
   * 1 première couche, 2 machine, 3 débit du filament, 4 axe Z) ; durée
   * estimée du mouvement (s). */
  requested: Float32Array;
  limits: Uint8Array;
  times: Float32Array;
  report: Report;
  /** Durée du calcul dans le worker (ms). */
  ms: number;
}

/** Réponse d'un chargement (modèle, profil). Un profil lisible mais aux
 * valeurs fautives garde `profile` (lecture pour l'éditeur). */
export type LoadResult<T> = { ok: true; model?: ModelInfo; profile?: T; issues?: Issue[] } | { ok: false; issues: Issue[]; profile?: T };
