// Éditeur de nœuds (R-015) : le `.weave` écrit par un graphe se lit et se
// calcule sans erreur, donne le même parcours que le modèle équivalent écrit
// à la main, et le graphe rangé dans le modèle se relit à l'identique.
// `npm run test:nodes` après `cargo build -p fabweave-cli`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, makeNode, readGraph, starterGraph, type Graph } from '../src/lib/workshop/nodes.ts';

const BIN = process.env.FABWEAVE_BIN ?? join(import.meta.dirname, '../../target/debug/fabweave');
const dir = mkdtempSync(join(tmpdir(), 'fabweave-nodes-'));

function stats(weave: string, name: string) {
  const f = join(dir, name);
  writeFileSync(f, weave);
  return JSON.parse(execFileSync(BIN, ['stats', f, '--json'], { encoding: 'utf8' }));
}

function text(g: Graph): string {
  const r = generate(g);
  assert.ok(r.ok, JSON.stringify(!r.ok && r.errors));
  return r.text;
}

test('le graphe de départ se vérifie avec fabweave check', () => {
  const f = join(dir, 'depart.weave');
  writeFileSync(f, text(starterGraph()));
  execFileSync(BIN, ['check', f]); // échoue (code ≠ 0) au moindre message bloquant
});

test('courbe → révolution → effet → impression : même parcours qu’à la main', () => {
  const generated = stats(text(starterGraph()), 'graphe.weave');
  const hand = `format = "fabweave.model"
version = 2
[meta]
name = "À la main"
category = "Essais"
[params.silhouette]
type = "curve"
label = "Silhouette"
unit = "mm"
default = [[30, 0], [40, 40], [28, 90]]
min = [8, 0]
max = [100, 250]
points = [2, 16]
---
let w = printer.nozzle_diameter * 2.0;
let wall = revolve(#{ profile: params.silhouette, twist: 0.0, taper: 0.0, start: 0.2, pitch: printer.layer_height, segments: 180 });
let fx = effect("weave", #{ intensity: 1.0, repeats: 24.0, from: 0.0, transition: 4.0 });
path_of(wall, fx, w)
`.replace('path_of(wall, fx, w)', 'let path = new_path();\npath.travel_to(wall);\npath.print_effect(wall, fx, w, printer.layer_height);\npath');
  const manual = stats(hand, 'main.weave');
  assert.equal(generated.ok, true);
  assert.deepEqual(generated.stats, manual.stats);
});

test('le graphe rangé dans le modèle se relit à l’identique', () => {
  const g = starterGraph();
  const back = readGraph(text(g));
  assert.deepEqual(back, g);
  assert.equal(readGraph('format = "fabweave.model"\n---\nnew_path()'), null, 'un modèle écrit à la main n’a pas de graphe');
});

test('une boucle et une modulation gardent leurs variables dans leur portée', () => {
  const g: Graph = {
    version: 1,
    meta: { name: 'Anneaux', category: 'Essais', description: '' },
    nodes: [makeNode('start', 'a', 0, 0), makeNode('repeat', 'b', 0, 0), makeNode('op', 'c', 0, 0), makeNode('circle', 'd', 0, 0), makeNode('modulate_z', 'e', 0, 0), makeNode('fn', 'f', 0, 0), makeNode('print', 'g', 0, 0)],
    wires: [
      { from: { node: 'a', port: 'out' }, to: { node: 'b', port: 'in' } },
      { from: { node: 'b', port: 'body' }, to: { node: 'g', port: 'in' } },
      { from: { node: 'b', port: 'i' }, to: { node: 'c', port: 'a' } },
      { from: { node: 'c', port: 'v' }, to: { node: 'd', port: 'z' } },
      { from: { node: 'd', port: 'v' }, to: { node: 'e', port: 'pts' } },
      { from: { node: 'e', port: 't' }, to: { node: 'f', port: 'x' } },
      { from: { node: 'f', port: 'v' }, to: { node: 'e', port: 'dz' } },
      { from: { node: 'e', port: 'v' }, to: { node: 'g', port: 'pts' } },
    ],
  };
  g.nodes[1].values.n = 5;
  g.nodes[2].props.op = '×';
  g.nodes[2].values.b = 0.4;
  g.nodes[5].props.fn = 'sin';
  const s = text(g);
  assert.match(s, /for i\d+ in 0\.\.floor\(5\.0\)\.to_int\(\) \{/);
  assert.match(s, /modulate_z\(\|t, x, y, z\| /);
  const r = stats(s, 'boucle.weave');
  assert.equal(r.ok, true, JSON.stringify(r.issues));
  // L'indice utilisé hors de sa boucle est une erreur nommée.
  g.wires.push({ from: { node: 'b', port: 'i' }, to: { node: 'g', port: 'w' } });
  g.wires = g.wires.filter((w) => !(w.to.node === 'g' && w.to.port === 'w') || w.from.node === 'b');
  const moved = { ...g, wires: g.wires.map((w) => (w.from.node === 'b' && w.from.port === 'body' ? { ...w, from: { node: 'a', port: 'out' } } : w)).filter((w) => !(w.from.node === 'a' && w.to.node === 'b')) };
  const bad = generate(moved);
  assert.ok(!bad.ok && bad.errors.some((e) => e.code === 'scope'), JSON.stringify(bad));
});

test('une entrée requise non reliée est signalée', () => {
  const g = starterGraph();
  g.wires = g.wires.filter((w) => w.to.port !== 'profile');
  const r = generate(g);
  assert.ok(!r.ok && r.errors.some((e) => e.code === 'unconnected' && e.port === 'profile'));
});
