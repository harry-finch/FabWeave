// Langue `.weave` pour CodeMirror (R-015) : en-tête TOML jusqu'à la ligne
// `---`, puis script Rhai (proche de Rust pour la coloration) ; complétion
// des fonctions de l'API, des variables fournies et des paramètres déclarés.

import { StreamLanguage, type StreamParser } from '@codemirror/language';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { rust } from '@codemirror/legacy-modes/mode/rust';
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';

interface State {
  script: boolean;
  inner: unknown;
}

const weaveParser: StreamParser<State> = {
  name: 'weave',
  startState: (unit) => ({ script: false, inner: toml.startState!(unit) }),
  copyState: (s) => ({
    script: s.script,
    inner: (s.script ? rust : toml).copyState ? (s.script ? rust : toml).copyState!(s.inner as never) : structuredClone(s.inner),
  }),
  token(stream, state) {
    if (!state.script && stream.sol() && stream.match(/^---\s*$/)) {
      state.script = true;
      state.inner = rust.startState!(stream.indentUnit);
      return 'meta';
    }
    return (state.script ? rust : toml).token(stream, state.inner as never);
  },
};

export const weaveLanguage = StreamLanguage.define(weaveParser);

/** Fonctions et méthodes de l'API (WEAVE_FORMAT), pour la complétion. */
const API: [string, string][] = [
  ['new_path()', 'parcours vide'],
  ['print_to(x, y, z, w, h)', 'imprime jusqu’au point'],
  ['print_polar(r, a, z, w, h)', 'imprime en coordonnées cylindriques'],
  ['travel_to(x, y, z)', 'déplacement sans extrusion'],
  ['print_points(pts, w, h)', 'imprime une liste de points'],
  ['print_effect(pts, fx, w, h)', 'imprime avec un effet'],
  ['bridge_to(x, y, z, w, h, flow)', 'pont'],
  ['set_speed(v)', 'vitesse en mm/s'],
  ['set_speed_factor(f)', 'facteur de vitesse'],
  ['set_fan(p)', 'ventilateur en %'],
  ['note(texte)', 'annotation'],
  ['pause(texte)', 'pause de l’imprimante'],
  ['blob(volume, durée)', 'goutte'],
  ['wipe(longueur)', 'essuyage'],
  ['points()', 'liste de points vide'],
  ['line(x0, y0, z0, x1, y1, z1, segments)', 'segment'],
  ['arc(cx, cy, z, r, start, sweep, segments)', 'arc'],
  ['circle(cx, cy, z, r, start, segments)', 'cercle'],
  ['polygon(cx, cy, z, r, sides, start)', 'polygone'],
  ['rectangle(x0, y0, z, dx, dy)', 'rectangle'],
  ['spiral(cx, cy, z, r0, r1, start, turns, spt)', 'spirale à plat'],
  ['helix(cx, cy, z0, r0, r1, start, turns, pitch, spt)', 'hélice'],
  ['zigzag(x0, y0, z, length, spacing, lines)', 'zigzag'],
  ['sine(x0, y0, z, length, amplitude, period, spp)', 'onde'],
  ['translate(dx, dy, dz)', 'déplacer des points'],
  ['rotate(angle, cx, cy)', 'tourner des points'],
  ['scale(k, cx, cy)', 'mettre à l’échelle'],
  ['copies(n, dx, dy, dz)', 'copies décalées'],
  ['repeat_z(n, dz)', 'empiler'],
  ['polar_copies(n, cx, cy)', 'copies polaires'],
  ['modulate_z(|t, x, y, z| dz)', 'moduler en Z'],
  ['modulate_r(cx, cy, |t, a, z| dr)', 'moduler le rayon'],
  ['fill_lines(spacing, angle, inset)', 'lignes de remplissage'],
  ['fill_rings(spacing, inset)', 'anneaux concentriques'],
  ['section(kind, sides, depth)', 'section vue de dessus'],
  ['twist_angle(kind, degrees, t)', 'torsion'],
  ['cage(rings, per_ring, offsets, softness)', 'cage de déformation'],
  ['revolve(#{ profile, pitch, start })', 'spirale suivant une silhouette'],
  ['revolve_ring(opts, z)', 'tour fermé'],
  ['adaptive_layers(profile, start, min, max, nozzle)', 'couches variables'],
  ['effect(kind, #{ intensity, repeats })', 'effet de parcours'],
  ['warn(texte)', 'avertissement du modèle'],
  ['fail(texte)', 'refus du modèle'],
  ['noise(x, y, z)', 'bruit 3D'],
  ['lerp(a, b, t)', 'mélange'],
  ['clamp(x, lo, hi)', 'borne'],
];

const VARS: Completion[] = [
  { label: 'printer.nozzle_diameter', type: 'variable', detail: 'buse (mm)' },
  { label: 'printer.layer_height', type: 'variable', detail: 'couche (mm)' },
  { label: 'printer.first_layer_height', type: 'variable', detail: '1re couche (mm)' },
  { label: 'PI', type: 'constant' },
  { label: 'TAU', type: 'constant' },
];

/** Complétion : API, variables, et `params.<id>` d'après l'en-tête du texte. */
export function weaveCompletion(ctx: CompletionContext): CompletionResult | null {
  const word = ctx.matchBefore(/[\w.]+/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const text = ctx.state.doc.toString();
  const params: Completion[] = [...text.matchAll(/^\[params\.([a-z_][a-z0-9_]*)\]/gm)].map((m) => ({ label: `params.${m[1]}`, type: 'property', detail: 'paramètre' }));
  const api: Completion[] = API.map(([sig, info]) => ({ label: sig.replace(/\(.*$/, ''), type: 'function', detail: sig, info }));
  const dot = word.text.lastIndexOf('.');
  return { from: dot >= 0 && !word.text.startsWith('params') && !word.text.startsWith('printer') ? word.from + dot + 1 : word.from, options: [...params, ...VARS, ...api], validFor: /^[\w.]*$/ };
}
