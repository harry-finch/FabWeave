// Éditeur de nœuds de l'atelier (R-015) : catalogue des nœuds, génération du
// `.weave` et sérialisation du graphe. Sans dépendance (testé avec Node :
// `node --test tests/`).
//
// Deux sortes de nœuds :
// - **expressions** (nombres, paramètres, maths, logique, listes de points,
//   formes, effets…) : chacune devient une variable `let vN = …;`, émise dans
//   la portée la plus extérieure où ses entrées existent (une expression qui
//   ne dépend pas de l'indice d'une boucle n'est pas recalculée à chaque
//   tour) ;
// - **actions** (imprimer, déplacer, vitesse, note, pause, répéter…) : reliées
//   par leurs fils « suite », depuis le nœud Départ, elles donnent l'ordre du
//   parcours. « Répéter » a un corps, avec son indice ; « Moduler en Z » une
//   fonction des variables `t, x, y, z`.
//
// Le graphe est rangé dans le modèle, en commentaire de l'en-tête
// (`# fabweave.graph <base64>`), pour être rouvert. Un `.weave` écrit à la
// main ne se transforme pas en graphe.

export type PortType = 'num' | 'bool' | 'text' | 'pts' | 'list' | 'curve' | 'section' | 'cage' | 'effect' | 'drawing' | 'nums' | 'flow';

export type Label = { fr: string; en: string };
const L = (fr: string, en = fr): Label => ({ fr, en });

export interface PortDef {
  id: string;
  label: Label;
  type: PortType;
  /** Valeur saisie dans le nœud quand l'entrée n'est pas reliée. */
  default?: number | string | boolean;
  /** Types acceptés en plus du sien (impression : points ou liste de chaînes). */
  accepts?: PortType[];
  /** Entrée facultative (sans valeur ni fil : absente du code). */
  optional?: boolean;
}

export interface PropDef {
  id: string;
  label: Label;
  kind: 'text' | 'num' | 'choice' | 'bool';
  options?: string[];
  default: string | number | boolean;
}

export type Category = 'input' | 'machine' | 'math' | 'logic' | 'points' | 'transform' | 'shape' | 'fill' | 'action';

export interface NodeDef {
  type: string;
  cat: Category;
  title: Label;
  inputs: PortDef[];
  outputs: PortDef[];
  props?: PropDef[];
  /** Expression d'une sortie, à partir du code des entrées. */
  expr?: (a: Args, n: GraphNode, port: string) => string;
  /** Instructions d'une action (`path` est le parcours). */
  stmt?: (a: Args, n: GraphNode, src: Record<string, PortType | undefined>) => string[];
  /** Paramètre de l'en-tête TOML. */
  header?: (n: GraphNode) => string;
  /** Sorties qui sont des variables liées par ce nœud, et l'entrée évaluée dans leur portée. */
  scope?: { vars: Record<string, string>; inner: string };
}

type Args = Record<string, string>;

export interface GraphNode {
  id: string;
  type: string;
  x: number;
  y: number;
  props: Record<string, string | number | boolean>;
  /** Valeurs saisies des entrées non reliées. */
  values: Record<string, string | number | boolean>;
}

export interface Wire {
  from: { node: string; port: string };
  to: { node: string; port: string };
}

export interface Graph {
  version: 1;
  meta: { name: string; category: string; description: string };
  nodes: GraphNode[];
  wires: Wire[];
}

// --- Écriture du code -------------------------------------------------------------

/** Nombre Rhai, toujours flottant (`2` → `2.0`) : pas de division entière. */
export const num = (v: number | string | boolean) => {
  const x = Number(v);
  if (!Number.isFinite(x)) return '0.0';
  const s = String(x);
  return /[.eE]/.test(s) ? s : `${s}.0`;
};
const str = (s: string) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const toml = (s: string) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const ident = (s: string) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^([0-9])/, '_$1') || 'p';

const n = (id: string, fr: string, en = fr, d: number | string | boolean = 0): PortDef => ({ id, label: L(fr, en), type: 'num', default: d });
const p = (id: string, fr: string, en = fr): PortDef => ({ id, label: L(fr, en), type: 'pts' });
const flowIn: PortDef = { id: 'in', label: L('', ''), type: 'flow' };
const flowOut: PortDef = { id: 'out', label: L('suite', 'next'), type: 'flow' };

const paramHead = (n: GraphNode, type: string, body: string) =>
  `[params.${ident(String(n.props.id))}]\ntype = "${type}"\nlabel = ${toml(String(n.props.label || n.props.id))}\n${n.props.unit ? `unit = ${toml(String(n.props.unit))}\n` : ''}${body}`;

const numParam = (type: 'float' | 'int'): NodeDef => ({
  type: type === 'float' ? 'param_float' : 'param_int',
  cat: 'input',
  title: type === 'float' ? L('Curseur', 'Slider') : L('Curseur entier', 'Integer slider'),
  inputs: [],
  outputs: [{ id: 'v', label: L('valeur', 'value'), type: 'num' }],
  props: [
    { id: 'id', label: L('identifiant', 'id'), kind: 'text', default: type === 'float' ? 'hauteur' : 'nombre' },
    { id: 'label', label: L('libellé', 'label'), kind: 'text', default: type === 'float' ? 'Hauteur' : 'Nombre' },
    { id: 'unit', label: L('unité', 'unit'), kind: 'text', default: type === 'float' ? 'mm' : '' },
    { id: 'default', label: L('défaut', 'default'), kind: 'num', default: type === 'float' ? 60 : 6 },
    { id: 'min', label: L('min'), kind: 'num', default: type === 'float' ? 10 : 1 },
    { id: 'max', label: L('max'), kind: 'num', default: type === 'float' ? 200 : 60 },
  ],
  header: (nd) => {
    const f = (v: unknown) => (type === 'int' ? String(Math.round(Number(v))) : num(v as number));
    return paramHead(nd, type, `default = ${f(nd.props.default)}\nmin = ${f(nd.props.min)}\nmax = ${f(nd.props.max)}\n`);
  },
  expr: (_, nd) => `params.${ident(String(nd.props.id))}`,
});

const fns = ['sin', 'cos', 'tan', 'sqrt', 'abs', 'floor', 'round', 'exp', 'ln', 'rad', 'deg'];

export const NODES: NodeDef[] = [
  // --- Entrées --------------------------------------------------------------------
  { type: 'start', cat: 'action', title: L('Départ', 'Start'), inputs: [], outputs: [flowOut] },
  { type: 'number', cat: 'input', title: L('Nombre', 'Number'), inputs: [n('v', 'valeur', 'value', 1)], outputs: [{ id: 'v', label: L(''), type: 'num' }], expr: (a) => a.v },
  numParam('float'),
  numParam('int'),
  {
    type: 'param_bool',
    cat: 'input',
    title: L('Case', 'Checkbox'),
    inputs: [],
    outputs: [{ id: 'v', label: L('oui / non', 'yes / no'), type: 'bool' }],
    props: [
      { id: 'id', label: L('identifiant', 'id'), kind: 'text', default: 'fond' },
      { id: 'label', label: L('libellé', 'label'), kind: 'text', default: 'Fond' },
      { id: 'default', label: L('défaut', 'default'), kind: 'bool', default: true },
    ],
    header: (nd) => paramHead(nd, 'bool', `default = ${nd.props.default ? 'true' : 'false'}\n`),
    expr: (_, nd) => `params.${ident(String(nd.props.id))}`,
  },
  {
    type: 'param_choice',
    cat: 'input',
    title: L('Choix', 'Choice'),
    inputs: [],
    outputs: [{ id: 'v', label: L('valeur', 'value'), type: 'text' }],
    props: [
      { id: 'id', label: L('identifiant', 'id'), kind: 'text', default: 'motif' },
      { id: 'label', label: L('libellé', 'label'), kind: 'text', default: 'Motif' },
      { id: 'options', label: L('options (virgules)', 'options (commas)'), kind: 'text', default: 'lisse,onde' },
    ],
    header: (nd) => {
      const opts = String(nd.props.options).split(',').map((s) => s.trim()).filter(Boolean);
      return paramHead(nd, 'choice', `default = ${toml(opts[0] ?? 'a')}\noptions = [${opts.map(toml).join(', ')}]\n`);
    },
    expr: (_, nd) => `params.${ident(String(nd.props.id))}`,
  },
  {
    type: 'param_curve',
    cat: 'input',
    title: L('Silhouette', 'Silhouette'),
    inputs: [],
    outputs: [{ id: 'v', label: L('courbe', 'curve'), type: 'curve' }],
    props: [
      { id: 'id', label: L('identifiant', 'id'), kind: 'text', default: 'silhouette' },
      { id: 'label', label: L('libellé', 'label'), kind: 'text', default: 'Silhouette' },
      { id: 'default', label: L('points [[r, z], …]', 'points [[r, z], …]'), kind: 'text', default: '[[30, 0], [40, 40], [28, 90]]' },
      { id: 'min', label: L('min [r, z]'), kind: 'text', default: '[8, 0]' },
      { id: 'max', label: L('max [r, z]'), kind: 'text', default: '[100, 250]' },
    ],
    header: (nd) => paramHead({ ...nd, props: { ...nd.props, unit: 'mm' } }, 'curve', `default = ${nd.props.default}\nmin = ${nd.props.min}\nmax = ${nd.props.max}\npoints = [2, 16]\n`),
    expr: (_, nd) => `params.${ident(String(nd.props.id))}`,
  },
  {
    type: 'param_image',
    cat: 'input',
    title: L('Dessin', 'Drawing'),
    inputs: [],
    outputs: [{ id: 'v', label: L('dessin', 'drawing'), type: 'drawing' }],
    props: [
      { id: 'id', label: L('identifiant', 'id'), kind: 'text', default: 'logo' },
      { id: 'label', label: L('libellé', 'label'), kind: 'text', default: 'Logo' },
      { id: 'size', label: L('taille (mm)', 'size (mm)'), kind: 'num', default: 50 },
    ],
    header: (nd) => paramHead(nd, 'image', `size = ${num(nd.props.size as number)}\ndefault = ""\n`),
    expr: (_, nd) => `params.${ident(String(nd.props.id))}`,
  },
  {
    type: 'text',
    cat: 'input',
    title: L('Texte', 'Text'),
    inputs: [],
    outputs: [{ id: 'v', label: L('texte', 'text'), type: 'text' }],
    props: [
      { id: 'fr', label: L('français', 'French'), kind: 'text', default: 'Départ' },
      { id: 'en', label: L('anglais', 'English'), kind: 'text', default: 'Start' },
    ],
    expr: (_, nd) => `#{ fr: ${str(String(nd.props.fr))}, en: ${str(String(nd.props.en))} }`,
  },
  {
    type: 'numbers',
    cat: 'input',
    title: L('Liste de nombres', 'Number list'),
    inputs: [],
    outputs: [{ id: 'v', label: L('nombres', 'numbers'), type: 'nums' }],
    props: [{ id: 'values', label: L('valeurs (virgules)', 'values (commas)'), kind: 'text', default: '0, 0, 0, 0, 0, 0' }],
    expr: (_, nd) => `[${String(nd.props.values).split(',').map((s) => num(s.trim())).join(', ')}]`,
  },
  // --- Machine --------------------------------------------------------------------
  {
    type: 'machine',
    cat: 'machine',
    title: L('Machine', 'Machine'),
    inputs: [],
    outputs: [
      { id: 'nozzle', label: L('buse', 'nozzle'), type: 'num' },
      { id: 'layer', label: L('couche', 'layer'), type: 'num' },
      { id: 'first', label: L('1re couche', '1st layer'), type: 'num' },
    ],
    expr: (_, __, port) => ({ nozzle: 'printer.nozzle_diameter', layer: 'printer.layer_height', first: 'printer.first_layer_height' })[port] ?? '0.0',
  },
  { type: 'pi', cat: 'machine', title: L('π'), inputs: [], outputs: [{ id: 'v', label: L('π'), type: 'num' }], expr: () => 'PI' },
  // --- Maths ----------------------------------------------------------------------
  {
    type: 'op',
    cat: 'math',
    title: L('Opération', 'Operation'),
    inputs: [n('a', 'a', 'a', 1), n('b', 'b', 'b', 1)],
    outputs: [{ id: 'v', label: L(''), type: 'num' }],
    props: [{ id: 'op', label: L('opération', 'operation'), kind: 'choice', options: ['+', '−', '×', '÷', '^', 'min', 'max'], default: '×' }],
    expr: (a, nd) => {
      const op = String(nd.props.op);
      if (op === '^') return `pow(${a.a}, ${a.b})`;
      if (op === 'min' || op === 'max') return `${op}(${a.a}, ${a.b})`;
      return `(${a.a} ${({ '+': '+', '−': '-', '×': '*', '÷': '/' } as Record<string, string>)[op] ?? '*'} ${a.b})`;
    },
  },
  {
    type: 'fn',
    cat: 'math',
    title: L('Fonction', 'Function'),
    inputs: [n('x', 'x', 'x', 0)],
    outputs: [{ id: 'v', label: L(''), type: 'num' }],
    props: [{ id: 'fn', label: L('fonction', 'function'), kind: 'choice', options: fns, default: 'sin' }],
    expr: (a, nd) => `${fns.includes(String(nd.props.fn)) ? nd.props.fn : 'sin'}(${a.x})`,
  },
  { type: 'lerp', cat: 'math', title: L('Mélange', 'Lerp'), inputs: [n('a', 'a', 'a', 0), n('b', 'b', 'b', 1), n('t', 't', 't', 0.5)], outputs: [{ id: 'v', label: L(''), type: 'num' }], expr: (a) => `lerp(${a.a}, ${a.b}, ${a.t})` },
  { type: 'clamp', cat: 'math', title: L('Borne', 'Clamp'), inputs: [n('x', 'x'), n('lo', 'min', 'min', 0), n('hi', 'max', 'max', 1)], outputs: [{ id: 'v', label: L(''), type: 'num' }], expr: (a) => `clamp(${a.x}, ${a.lo}, ${a.hi})` },
  { type: 'noise', cat: 'math', title: L('Bruit', 'Noise'), inputs: [n('x', 'x'), n('y', 'y'), n('z', 'z')], outputs: [{ id: 'v', label: L(''), type: 'num' }], expr: (a) => `noise(${a.x}, ${a.y}, ${a.z})` },
  { type: 'curve_at', cat: 'math', title: L('Rayon de la silhouette', 'Silhouette radius'), inputs: [{ id: 'c', label: L('courbe', 'curve'), type: 'curve' }, n('z', 'hauteur', 'height', 0)], outputs: [{ id: 'v', label: L('rayon', 'radius'), type: 'num' }], expr: (a) => `${a.c}.at(${a.z})` },
  { type: 'curve_top', cat: 'math', title: L('Haut de la silhouette', 'Silhouette top'), inputs: [{ id: 'c', label: L('courbe', 'curve'), type: 'curve' }], outputs: [{ id: 'v', label: L('hauteur', 'height'), type: 'num' }], expr: (a) => `${a.c}.max_z` },
  // --- Logique --------------------------------------------------------------------
  {
    type: 'compare',
    cat: 'logic',
    title: L('Comparer', 'Compare'),
    inputs: [n('a', 'a'), n('b', 'b')],
    outputs: [{ id: 'v', label: L(''), type: 'bool' }],
    props: [{ id: 'op', label: L('comparaison', 'comparison'), kind: 'choice', options: ['<', '≤', '>', '≥', '=', '≠'], default: '<' }],
    expr: (a, nd) => `(${a.a} ${({ '<': '<', '≤': '<=', '>': '>', '≥': '>=', '=': '==', '≠': '!=' } as Record<string, string>)[String(nd.props.op)] ?? '<'} ${a.b})`,
  },
  {
    type: 'logic',
    cat: 'logic',
    title: L('Et / ou', 'And / or'),
    inputs: [{ id: 'a', label: L('a'), type: 'bool', default: true }, { id: 'b', label: L('b'), type: 'bool', default: true }],
    outputs: [{ id: 'v', label: L(''), type: 'bool' }],
    props: [{ id: 'op', label: L('opération', 'operation'), kind: 'choice', options: ['et', 'ou'], default: 'et' }],
    expr: (a, nd) => `(${a.a} ${nd.props.op === 'ou' ? '||' : '&&'} ${a.b})`,
  },
  { type: 'not', cat: 'logic', title: L('Non', 'Not'), inputs: [{ id: 'a', label: L('a'), type: 'bool', default: false }], outputs: [{ id: 'v', label: L(''), type: 'bool' }], expr: (a) => `!${a.a}` },
  { type: 'equals_text', cat: 'logic', title: L('Choix égal à', 'Choice equals'), inputs: [{ id: 'a', label: L('choix', 'choice'), type: 'text', default: '' }], outputs: [{ id: 'v', label: L(''), type: 'bool' }], props: [{ id: 'value', label: L('valeur', 'value'), kind: 'text', default: 'onde' }], expr: (a, nd) => `(${a.a} == ${str(String(nd.props.value))})` },
  {
    type: 'if',
    cat: 'logic',
    title: L('Si', 'If'),
    inputs: [{ id: 'c', label: L('condition'), type: 'bool', default: true }, n('a', 'alors', 'then', 1), n('b', 'sinon', 'else', 0)],
    outputs: [{ id: 'v', label: L(''), type: 'num' }],
    expr: (a) => `if ${a.c} { ${a.a} } else { ${a.b} }`,
  },
  // --- Listes de points -------------------------------------------------------------
  { type: 'circle', cat: 'points', title: L('Cercle', 'Circle'), inputs: [n('cx', 'cx'), n('cy', 'cy'), n('z', 'z', 'z', 0.2), n('r', 'rayon', 'radius', 20), n('start', 'départ', 'start', 0), n('seg', 'segments', 'segments', 120)], outputs: [p('v', 'points')], expr: (a) => `circle(${a.cx}, ${a.cy}, ${a.z}, ${a.r}, ${a.start}, floor(${a.seg}).to_int())` },
  { type: 'polygon', cat: 'points', title: L('Polygone', 'Polygon'), inputs: [n('cx', 'cx'), n('cy', 'cy'), n('z', 'z', 'z', 0.2), n('r', 'rayon', 'radius', 20), n('sides', 'côtés', 'sides', 6), n('start', 'départ', 'start', 0)], outputs: [p('v', 'points')], expr: (a) => `polygon(${a.cx}, ${a.cy}, ${a.z}, ${a.r}, floor(${a.sides}).to_int(), ${a.start})` },
  { type: 'rectangle', cat: 'points', title: L('Rectangle'), inputs: [n('x0', 'x0', 'x0', -20), n('y0', 'y0', 'y0', -20), n('z', 'z', 'z', 0.2), n('dx', 'largeur', 'width', 40), n('dy', 'profondeur', 'depth', 40)], outputs: [p('v', 'points')], expr: (a) => `rectangle(${a.x0}, ${a.y0}, ${a.z}, ${a.dx}, ${a.dy})` },
  { type: 'line', cat: 'points', title: L('Segment', 'Line'), inputs: [n('x0', 'x0'), n('y0', 'y0'), n('z0', 'z0', 'z0', 0.2), n('x1', 'x1', 'x1', 20), n('y1', 'y1'), n('z1', 'z1', 'z1', 0.2), n('seg', 'segments', 'segments', 10)], outputs: [p('v', 'points')], expr: (a) => `line(${a.x0}, ${a.y0}, ${a.z0}, ${a.x1}, ${a.y1}, ${a.z1}, floor(${a.seg}).to_int())` },
  { type: 'helix', cat: 'points', title: L('Hélice', 'Helix'), inputs: [n('cx', 'cx'), n('cy', 'cy'), n('z', 'z départ', 'z start', 0.2), n('r0', 'rayon bas', 'bottom radius', 20), n('r1', 'rayon haut', 'top radius', 20), n('start', 'départ', 'start', 0), n('turns', 'tours', 'turns', 100), n('pitch', 'pas', 'pitch', 0.2), n('spt', 'points/tour', 'points/turn', 120)], outputs: [p('v', 'points')], expr: (a) => `helix(${a.cx}, ${a.cy}, ${a.z}, ${a.r0}, ${a.r1}, ${a.start}, ${a.turns}, ${a.pitch}, floor(${a.spt}).to_int())` },
  { type: 'spiral', cat: 'points', title: L('Spirale à plat', 'Flat spiral'), inputs: [n('cx', 'cx'), n('cy', 'cy'), n('z', 'z', 'z', 0.2), n('r0', 'rayon départ', 'start radius', 2), n('r1', 'rayon fin', 'end radius', 20), n('start', 'départ', 'start', 0), n('turns', 'tours', 'turns', 10), n('spt', 'points/tour', 'points/turn', 90)], outputs: [p('v', 'points')], expr: (a) => `spiral(${a.cx}, ${a.cy}, ${a.z}, ${a.r0}, ${a.r1}, ${a.start}, ${a.turns}, floor(${a.spt}).to_int())` },
  { type: 'zigzag', cat: 'points', title: L('Zigzag'), inputs: [n('x0', 'x0', 'x0', -20), n('y0', 'y0', 'y0', -20), n('z', 'z', 'z', 0.2), n('len', 'longueur', 'length', 40), n('sp', 'écart', 'spacing', 0.5), n('lines', 'lignes', 'lines', 80)], outputs: [p('v', 'points')], expr: (a) => `zigzag(${a.x0}, ${a.y0}, ${a.z}, ${a.len}, ${a.sp}, floor(${a.lines}).to_int())` },
  { type: 'sine', cat: 'points', title: L('Onde', 'Sine'), inputs: [n('x0', 'x0', 'x0', -20), n('y0', 'y0'), n('z', 'z', 'z', 0.2), n('len', 'longueur', 'length', 40), n('amp', 'amplitude', 'amplitude', 2), n('period', 'période', 'period', 5), n('spp', 'points/période', 'points/period', 16)], outputs: [p('v', 'points')], expr: (a) => `sine(${a.x0}, ${a.y0}, ${a.z}, ${a.len}, ${a.amp}, ${a.period}, floor(${a.spp}).to_int())` },
  // --- Transformations ----------------------------------------------------------------
  { type: 'translate', cat: 'transform', title: L('Déplacer', 'Translate'), inputs: [p('pts', 'points'), n('dx', 'dx'), n('dy', 'dy'), n('dz', 'dz')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.translate(${a.dx}, ${a.dy}, ${a.dz})` },
  { type: 'rotate', cat: 'transform', title: L('Tourner', 'Rotate'), inputs: [p('pts', 'points'), n('angle', 'angle (rad)', 'angle (rad)', 0), n('cx', 'cx'), n('cy', 'cy')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.rotate(${a.angle}, ${a.cx}, ${a.cy})` },
  { type: 'scale', cat: 'transform', title: L('Échelle', 'Scale'), inputs: [p('pts', 'points'), n('k', 'facteur', 'factor', 1), n('cx', 'cx'), n('cy', 'cy')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.scale(${a.k}, ${a.cx}, ${a.cy})` },
  { type: 'mirror', cat: 'transform', title: L('Miroir', 'Mirror'), inputs: [p('pts', 'points'), n('at', 'position', 'position', 0)], outputs: [p('v', 'points')], props: [{ id: 'axis', label: L('axe', 'axis'), kind: 'choice', options: ['x', 'y'], default: 'x' }], expr: (a, nd) => `${a.pts}.mirror_${nd.props.axis === 'y' ? 'y' : 'x'}(${a.at})` },
  { type: 'copies', cat: 'transform', title: L('Copies'), inputs: [p('pts', 'points'), n('n', 'nombre', 'count', 3), n('dx', 'dx', 'dx', 30), n('dy', 'dy'), n('dz', 'dz')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.copies(floor(${a.n}).to_int(), ${a.dx}, ${a.dy}, ${a.dz})` },
  { type: 'repeat_z', cat: 'transform', title: L('Empiler', 'Stack'), inputs: [p('pts', 'points'), n('n', 'couches', 'layers', 10), n('dz', 'dz', 'dz', 0.2)], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.repeat_z(floor(${a.n}).to_int(), ${a.dz})` },
  { type: 'polar', cat: 'transform', title: L('Copies polaires', 'Polar copies'), inputs: [p('pts', 'points'), n('n', 'nombre', 'count', 6), n('cx', 'cx'), n('cy', 'cy')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.polar_copies(floor(${a.n}).to_int(), ${a.cx}, ${a.cy})` },
  { type: 'reverse', cat: 'transform', title: L('Inverser', 'Reverse'), inputs: [p('pts', 'points')], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.reverse()` },
  { type: 'join', cat: 'transform', title: L('Joindre', 'Join'), inputs: [p('a', 'a'), p('b', 'b')], outputs: [p('v', 'points')], expr: (a) => `(${a.a} + ${a.b})` },
  { type: 'subdivide', cat: 'transform', title: L('Subdiviser', 'Subdivide'), inputs: [p('pts', 'points'), n('max', 'segment max', 'max segment', 1)], outputs: [p('v', 'points')], expr: (a) => `${a.pts}.subdivide(${a.max})` },
  {
    type: 'modulate_z',
    cat: 'transform',
    title: L('Moduler en Z', 'Modulate Z'),
    inputs: [p('pts', 'points'), n('dz', 'dz (de t, x, y, z)', 'dz (of t, x, y, z)', 0)],
    outputs: [p('v', 'points'), { id: 't', label: L('t'), type: 'num' }, { id: 'x', label: L('x'), type: 'num' }, { id: 'y', label: L('y'), type: 'num' }, { id: 'z', label: L('z'), type: 'num' }],
    scope: { vars: { t: 't', x: 'x', y: 'y', z: 'z' }, inner: 'dz' },
    expr: (a) => `${a.pts}.modulate_z(|t, x, y, z| ${a.dz})`,
  },
  // --- Formes et effets -----------------------------------------------------------------
  {
    type: 'section',
    cat: 'shape',
    title: L('Section', 'Section'),
    inputs: [n('sides', 'côtés', 'sides', 8), n('depth', 'profondeur', 'depth', 0.15)],
    outputs: [{ id: 'v', label: L('section'), type: 'section' }],
    props: [{ id: 'kind', label: L('forme', 'shape'), kind: 'choice', options: ['round', 'faceted', 'petal', 'star', 'fluted', 'flower', 'teeth', 'drop'], default: 'petal' }],
    expr: (a, nd) => `section(${str(String(nd.props.kind))}, floor(${a.sides}).to_int(), ${a.depth})`,
  },
  {
    type: 'cage',
    cat: 'shape',
    title: L('Cage'),
    inputs: [n('rings', 'anneaux', 'rings', 3), n('per', 'points/anneau', 'points/ring', 6), { id: 'offsets', label: L('déplacements', 'offsets'), type: 'nums' }, n('soft', 'douceur', 'softness', 0.6)],
    outputs: [{ id: 'v', label: L('cage'), type: 'cage' }],
    expr: (a) => `cage(floor(${a.rings}).to_int(), floor(${a.per}).to_int(), ${a.offsets}, ${a.soft})`,
  },
  {
    type: 'revolve',
    cat: 'shape',
    title: L('Révolution', 'Revolve'),
    inputs: [
      { id: 'profile', label: L('silhouette', 'silhouette'), type: 'curve' },
      { id: 'section', label: L('section'), type: 'section', optional: true },
      { id: 'cage', label: L('cage'), type: 'cage', optional: true },
      n('twist', 'torsion (°)', 'twist (°)', 0),
      n('taper', 'resserrement', 'taper', 0),
      n('start', 'z départ', 'z start', 0.2),
      n('pitch', 'pas', 'pitch', 0.2),
      n('seg', 'points/tour', 'points/turn', 180),
    ],
    outputs: [p('v', 'spirale')],
    expr: (a) =>
      `revolve(#{ profile: ${a.profile}${a.section ? `, section: ${a.section}` : ''}${a.cage ? `, cage: ${a.cage}` : ''}, twist: ${a.twist}, taper: ${a.taper}, start: ${a.start}, pitch: ${a.pitch}, segments: floor(${a.seg}).to_int() })`,
  },
  {
    type: 'effect',
    cat: 'shape',
    title: L('Effet', 'Effect'),
    inputs: [n('intensity', 'intensité', 'intensity', 1), n('repeats', 'répétitions', 'repeats', 24), n('from', 'dès z', 'from z', 0), n('transition', 'transition', 'transition', 4)],
    outputs: [{ id: 'v', label: L('effet', 'effect'), type: 'effect' }],
    props: [{ id: 'kind', label: L('effet', 'effect'), kind: 'choice', options: ['waves', 'weave', 'columns', 'spikes', 'grain', 'lace', 'bead'], default: 'weave' }],
    expr: (a, nd) => `effect(${str(String(nd.props.kind))}, #{ intensity: ${a.intensity}, repeats: ${a.repeats}, from: ${a.from}, transition: ${a.transition} })`,
  },
  // --- Remplissages, dessin -------------------------------------------------------------
  { type: 'fill_lines', cat: 'fill', title: L('Lignes de remplissage', 'Fill lines'), inputs: [{ id: 'c', label: L('contour(s)', 'outline(s)'), type: 'pts', accepts: ['list'] }, n('sp', 'écart', 'spacing', 0.45), n('angle', 'angle (rad)', 'angle (rad)', 0.785), n('inset', 'retrait', 'inset', 0.3)], outputs: [{ id: 'v', label: L('chaînes', 'chains'), type: 'list' }], expr: (a) => `${a.c}.fill_lines(${a.sp}, ${a.angle}, ${a.inset})` },
  { type: 'fill_rings', cat: 'fill', title: L('Anneaux', 'Rings'), inputs: [p('c', 'contour'), n('sp', 'écart', 'spacing', 0.45), n('inset', 'retrait', 'inset', 0.3)], outputs: [{ id: 'v', label: L('anneaux', 'rings'), type: 'list' }], expr: (a) => `${a.c}.fill_rings(${a.sp}, ${a.inset})` },
  { type: 'revolve_ring', cat: 'fill', title: L('Tour de la silhouette', 'Silhouette ring'), inputs: [{ id: 'profile', label: L('silhouette', 'silhouette'), type: 'curve' }, { id: 'section', label: L('section'), type: 'section', optional: true }, n('z', 'hauteur', 'height', 0.2), n('seg', 'points', 'points', 180)], outputs: [p('v', 'contour')], expr: (a) => `revolve_ring(#{ profile: ${a.profile}${a.section ? `, section: ${a.section}` : ''}, start: ${a.z}, pitch: 1.0, segments: floor(${a.seg}).to_int() }, ${a.z})` },
  { type: 'contours', cat: 'fill', title: L('Contours du dessin', 'Drawing outlines'), inputs: [{ id: 'd', label: L('dessin', 'drawing'), type: 'drawing' }, n('z', 'hauteur', 'height', 0.2)], outputs: [{ id: 'v', label: L('contours', 'outlines'), type: 'list' }], expr: (a) => `${a.d}.contours().map(|c| c.translate(0.0, 0.0, ${a.z}))` },
  // --- Actions ----------------------------------------------------------------------------
  {
    type: 'print',
    cat: 'action',
    title: L('Imprimer', 'Print'),
    inputs: [flowIn, { id: 'pts', label: L('points ou chaînes', 'points or chains'), type: 'pts', accepts: ['list'] }, n('w', 'largeur', 'width', 0.6), n('h', 'hauteur', 'height', 0.2), { id: 'fx', label: L('effet', 'effect'), type: 'effect', optional: true }],
    outputs: [flowOut],
    stmt: (a, _, src) => {
      const one = (v: string) => (a.fx ? `path.print_effect(${v}, ${a.fx}, ${a.w}, ${a.h});` : `path.print_points(${v}, ${a.w}, ${a.h});`);
      if (src.pts === 'list') return [`for c in ${a.pts} {`, `    path.travel_to(c);`, `    ${one('c')}`, `}`];
      return [`path.travel_to(${a.pts});`, one(a.pts)];
    },
  },
  { type: 'travel', cat: 'action', title: L('Aller à', 'Travel to'), inputs: [flowIn, p('pts', 'points')], outputs: [flowOut], stmt: (a) => [`path.travel_to(${a.pts});`] },
  { type: 'speed', cat: 'action', title: L('Vitesse', 'Speed'), inputs: [flowIn, n('v', 'mm/s', 'mm/s', 30)], outputs: [flowOut], stmt: (a) => [`path.set_speed(${a.v});`] },
  { type: 'speed_factor', cat: 'action', title: L('Facteur de vitesse', 'Speed factor'), inputs: [flowIn, n('f', 'facteur', 'factor', 1)], outputs: [flowOut], stmt: (a) => [`path.set_speed_factor(${a.f});`] },
  { type: 'fan', cat: 'action', title: L('Ventilateur', 'Fan'), inputs: [flowIn, n('p', '%', '%', 100)], outputs: [flowOut], stmt: (a) => [`path.set_fan(${a.p});`] },
  { type: 'note', cat: 'action', title: L('Note', 'Note'), inputs: [flowIn, { id: 't', label: L('texte', 'text'), type: 'text', default: 'Note' }], outputs: [flowOut], stmt: (a) => [`path.note(${a.t});`] },
  { type: 'pause', cat: 'action', title: L('Pause'), inputs: [flowIn, { id: 't', label: L('texte', 'text'), type: 'text', default: 'Pause' }], outputs: [flowOut], stmt: (a) => [`path.pause(${a.t});`] },
  {
    type: 'repeat',
    cat: 'action',
    title: L('Répéter', 'Repeat'),
    inputs: [flowIn, n('n', 'fois', 'times', 3)],
    outputs: [{ id: 'body', label: L('corps', 'body'), type: 'flow' }, { id: 'i', label: L('indice', 'index'), type: 'num' }, flowOut],
    scope: { vars: { i: 'i' }, inner: 'body' },
  },
  {
    type: 'if_flow',
    cat: 'action',
    title: L('Si (actions)', 'If (actions)'),
    inputs: [flowIn, { id: 'c', label: L('condition'), type: 'bool', default: true }],
    outputs: [{ id: 'then', label: L('alors', 'then'), type: 'flow' }, flowOut],
  },
];

export const NODE_BY_TYPE: Record<string, NodeDef> = Object.fromEntries(NODES.map((d) => [d.type, d]));

/** Une sortie de ce type peut-elle aller dans cette entrée ? */
export function compatible(out: PortType, input: PortDef): boolean {
  return out === input.type || !!input.accepts?.includes(out);
}

export interface GenError {
  node: string;
  code: 'no_start' | 'unconnected' | 'scope' | 'cycle' | 'unknown_node' | 'two_starts';
  port?: string;
}

// --- Génération -------------------------------------------------------------------------

interface Frame {
  lines: string[];
  /** Variables d'expressions déjà émises dans cette portée : clé `nœud:port`. */
  done: Map<string, string>;
  /** Où ranger les expressions hissées depuis une portée intérieure. */
  hoist: number;
  /** Variables liées par cette portée : clé `nœud:port` → nom. */
  vars: Map<string, string>;
  indent: string;
}

/** Le `.weave` d'un graphe, ou ses erreurs (nœud, entrée). */
export function generate(g: Graph): { ok: true; text: string } | { ok: false; errors: GenError[] } {
  const errors: GenError[] = [];
  const byId = new Map(g.nodes.map((nd) => [nd.id, nd]));
  const into = new Map<string, Wire>(); // `nœud:entrée` → fil
  const outOf = new Map<string, Wire[]>(); // `nœud:sortie` → fils
  for (const w of g.wires) {
    into.set(`${w.to.node}:${w.to.port}`, w);
    outOf.set(`${w.from.node}:${w.from.port}`, [...(outOf.get(`${w.from.node}:${w.from.port}`) ?? []), w]);
  }
  for (const nd of g.nodes) if (!NODE_BY_TYPE[nd.type]) errors.push({ node: nd.id, code: 'unknown_node' });
  const starts = g.nodes.filter((nd) => nd.type === 'start');
  if (starts.length === 0) errors.push({ node: '', code: 'no_start' });
  if (starts.length > 1) errors.push({ node: starts[1].id, code: 'two_starts' });
  if (errors.length) return { ok: false, errors };

  let counter = 0;
  const frames: Frame[] = [{ lines: [], done: new Map(), hoist: 0, vars: new Map(), indent: '' }];
  const top = () => frames[frames.length - 1];
  const visiting = new Set<string>();

  /** Type de la sortie reliée à cette entrée. */
  const sourceType = (nodeId: string, port: string): PortType | undefined => {
    const w = into.get(`${nodeId}:${port}`);
    if (!w) return undefined;
    const src = byId.get(w.from.node);
    return src && NODE_BY_TYPE[src.type]?.outputs.find((o) => o.id === w.from.port)?.type;
  };

  /** Code d'une entrée : sa source, sa valeur saisie, ou rien (facultative) ; niveau de portée requis. */
  function input(nd: GraphNode, def: PortDef): { code: string; level: number } | null {
    const w = into.get(`${nd.id}:${def.id}`);
    if (w) return output(w.from.node, w.from.port);
    const v = nd.values[def.id] ?? def.default;
    if (v === undefined || v === '') {
      if (def.optional) return null;
      errors.push({ node: nd.id, code: 'unconnected', port: def.id });
      return { code: '()', level: 0 };
    }
    if (def.type === 'num') return { code: num(v as number), level: 0 };
    if (def.type === 'bool') return { code: v ? 'true' : 'false', level: 0 };
    if (def.type === 'text') return { code: str(String(v)), level: 0 };
    errors.push({ node: nd.id, code: 'unconnected', port: def.id });
    return { code: '()', level: 0 };
  }

  /** Code d'une sortie d'expression, émise en variable dans la portée la plus extérieure possible. */
  function output(nodeId: string, port: string): { code: string; level: number } {
    const key = `${nodeId}:${port}`;
    // Variable liée par une portée (indice d'une boucle, t/x/y/z d'une modulation).
    for (let k = frames.length - 1; k >= 0; k--) {
      const v = frames[k].vars.get(key);
      if (v) return { code: v, level: k };
    }
    const nd = byId.get(nodeId)!;
    const def = NODE_BY_TYPE[nd.type];
    if (def.scope && port in def.scope.vars) {
      errors.push({ node: nodeId, code: 'scope', port });
      return { code: '()', level: 0 };
    }
    for (let k = frames.length - 1; k >= 0; k--) {
      const v = frames[k].done.get(key);
      if (v) return { code: v, level: k };
    }
    if (visiting.has(key)) {
      errors.push({ node: nodeId, code: 'cycle' });
      return { code: '()', level: 0 };
    }
    visiting.add(key);
    let args: Args = {};
    let level = 0;
    let scoped: string | null = null;
    for (const inp of def.inputs) {
      if (inp.type === 'flow') continue;
      if (def.scope?.inner === inp.id) {
        // Fonction (modulation) : son corps dans une portée où t, x, y, z existent.
        const f: Frame = { lines: [], done: new Map(), hoist: 0, vars: new Map(), indent: '    ' };
        for (const [out, name] of Object.entries(def.scope.vars)) f.vars.set(`${nodeId}:${out}`, name);
        frames.push(f);
        const body = input(nd, inp);
        frames.pop();
        scoped = inp.id;
        args[inp.id] = f.lines.length ? `{\n${f.lines.map((l) => `    ${l}`).join('\n')}\n    ${body?.code ?? '0.0'}\n}` : (body?.code ?? '0.0');
        continue;
      }
      const r = input(nd, inp);
      if (r) {
        args[inp.id] = r.code;
        level = Math.max(level, r.level);
      }
    }
    void scoped;
    visiting.delete(key);
    const code = def.expr ? def.expr(args, nd, port) : '()';
    // Les valeurs simples restent en ligne ; le reste devient une variable.
    if (/^(params\.[a-z0-9_]+|printer\.[a-z_]+|PI|-?[0-9.eE+-]+)$/.test(code)) return { code, level };
    const name = `v${++counter}`;
    const f = frames[level];
    const line = `let ${name} = ${code};`;
    if (level === frames.length - 1) f.lines.push(line);
    else f.lines.splice(f.hoist++, 0, line);
    f.done.set(key, name);
    return { code: name, level };
  }

  /** Les actions à partir d'une sortie « suite ». */
  function chain(nodeId: string, port: string) {
    const seen = new Set<string>();
    let w = outOf.get(`${nodeId}:${port}`)?.[0];
    while (w) {
      const nd = byId.get(w.to.node)!;
      if (seen.has(nd.id)) {
        errors.push({ node: nd.id, code: 'cycle' });
        return;
      }
      seen.add(nd.id);
      const def = NODE_BY_TYPE[nd.type];
      const f = top();
      if (nd.type === 'repeat' || nd.type === 'if_flow') {
        const head = nd.type === 'repeat' ? input(nd, def.inputs[1])! : input(nd, def.inputs[1])!;
        const loopVar = `i${++counter}`;
        f.lines.push(nd.type === 'repeat' ? `for ${loopVar} in 0..floor(${head.code}).to_int() {` : `if ${head.code} {`);
        const inner: Frame = { lines: [], done: new Map(), hoist: 0, vars: new Map(), indent: '' };
        if (nd.type === 'repeat') inner.vars.set(`${nd.id}:i`, loopVar);
        // Les expressions hissées vont avant la boucle.
        f.hoist = f.lines.length - 1;
        frames.push(inner);
        chain(nd.id, nd.type === 'repeat' ? 'body' : 'then');
        frames.pop();
        f.lines.push(...inner.lines.map((l) => `    ${l}`), '}');
        f.hoist = f.lines.length;
      } else if (def.stmt) {
        const args: Args = {};
        const src: Record<string, PortType | undefined> = {};
        for (const inp of def.inputs) {
          if (inp.type === 'flow') continue;
          const r = input(nd, inp);
          if (r) args[inp.id] = r.code;
          src[inp.id] = sourceType(nd.id, inp.id) ?? inp.type;
        }
        top().lines.push(...def.stmt(args, nd, src));
        top().hoist = top().lines.length;
      }
      w = outOf.get(`${nd.id}:out`)?.[0];
    }
  }

  chain(starts[0].id, 'out');
  if (errors.length) return { ok: false, errors };

  const params = g.nodes.filter((nd) => NODE_BY_TYPE[nd.type].header).map((nd) => NODE_BY_TYPE[nd.type].header!(nd));
  const header = [
    `# fabweave.graph ${encodeGraph(g)}`,
    'format = "fabweave.model"',
    'version = 2',
    '',
    '[meta]',
    `name = ${toml(g.meta.name || 'Atelier')}`,
    `category = ${toml(g.meta.category || 'Atelier')}`,
    ...(g.meta.description ? [`description = ${toml(g.meta.description)}`] : []),
    'author = "Atelier FabWeave"',
    '',
    ...params.flatMap((s) => [s.trimEnd(), '']),
  ].join('\n');
  const script = ['// Écrit par l’éditeur de nœuds de l’atelier : modifier le graphe, pas ce code.', 'let path = new_path();', ...frames[0].lines, 'path'].join('\n');
  return { ok: true, text: `${header}---\n${script}\n` };
}

// --- Sérialisation ------------------------------------------------------------------------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}

function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (i + k < clean.length ? B64.indexOf(clean[i + k]) : 0));
    const v = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3];
    out.push((v >> 16) & 255);
    if (i + 2 < clean.length) out.push((v >> 8) & 255);
    if (i + 3 < clean.length) out.push(v & 255);
  }
  return new Uint8Array(out);
}

export const encodeGraph = (g: Graph) => toBase64(new TextEncoder().encode(JSON.stringify(g)));

/** Le graphe rangé dans un `.weave`, s'il y en a un. */
export function readGraph(weave: string): Graph | null {
  const m = /^# fabweave\.graph ([A-Za-z0-9+/=]+)\s*$/m.exec(weave);
  if (!m) return null;
  try {
    const g = JSON.parse(new TextDecoder().decode(fromBase64(m[1]))) as Graph;
    return g?.version === 1 && Array.isArray(g.nodes) && Array.isArray(g.wires) ? g : null;
  } catch {
    return null;
  }
}

/** Nouveau nœud d'un type, à une position. */
export function makeNode(type: string, id: string, x: number, y: number): GraphNode {
  const def = NODE_BY_TYPE[type];
  return {
    id,
    type,
    x,
    y,
    props: Object.fromEntries((def.props ?? []).map((pd) => [pd.id, pd.default])),
    values: {},
  };
}

/** Graphe de départ : un vase dont la silhouette se dessine, en trame. */
export function starterGraph(): Graph {
  const nodes = [
    makeNode('start', 'n1', 40, 40),
    makeNode('param_curve', 'n2', 40, 160),
    makeNode('machine', 'n3', 40, 420),
    makeNode('op', 'n4', 300, 420),
    makeNode('revolve', 'n5', 300, 140),
    makeNode('effect', 'n6', 300, 560),
    makeNode('print', 'n7', 580, 40),
  ];
  nodes[3].props.op = '×';
  nodes[3].values.b = 2;
  return {
    version: 1,
    meta: { name: 'Vase de l’atelier', category: 'Atelier', description: '' },
    nodes,
    wires: [
      { from: { node: 'n1', port: 'out' }, to: { node: 'n7', port: 'in' } },
      { from: { node: 'n2', port: 'v' }, to: { node: 'n5', port: 'profile' } },
      { from: { node: 'n3', port: 'nozzle' }, to: { node: 'n4', port: 'a' } },
      { from: { node: 'n5', port: 'v' }, to: { node: 'n7', port: 'pts' } },
      { from: { node: 'n4', port: 'v' }, to: { node: 'n7', port: 'w' } },
      { from: { node: 'n3', port: 'layer' }, to: { node: 'n7', port: 'h' } },
      { from: { node: 'n3', port: 'layer' }, to: { node: 'n5', port: 'pitch' } },
      { from: { node: 'n6', port: 'v' }, to: { node: 'n7', port: 'fx' } },
    ],
  };
}
