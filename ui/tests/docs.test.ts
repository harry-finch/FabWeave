// Documentation de la v1.0 (R-011) : le guide a les mêmes pages et les mêmes
// sections en français et en anglais, ses liens internes mènent à un
// fichier, son exemple de modèle se vérifie avec `fabweave check` ; chaque
// modèle du catalogue a sa fiche de validation, au même gabarit, listée dans
// le tableau récapitulatif.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const GUIDE = join(ROOT, 'docs/guide');
const VALIDATION = join(ROOT, 'docs/validation');
const BIN = process.env.FABWEAVE_BIN ?? join(ROOT, 'target/debug/fabweave');

const md = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? md(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []));
const headings = (text: string) => text.split('\n').filter((l) => /^#{1,3} /.test(l)).map((l) => l.match(/^#+/)![0]);
/** Liens relatifs d'un Markdown (hors adresses web et code), sans leur ancre. */
const links = (text: string) => [...text.replace(/```[\s\S]*?```|`[^`\n]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((u) => !/^[a-z]+:/i.test(u)).map((u) => u.split('#')[0]).filter(Boolean);

test('le guide a les mêmes pages et les mêmes sections en français et en anglais', () => {
  const fr = readdirSync(join(GUIDE, 'fr')).sort();
  const en = readdirSync(join(GUIDE, 'en')).sort();
  assert.deepEqual(en, fr);
  assert.ok(fr.length >= 10);
  for (const page of fr) {
    const a = readFileSync(join(GUIDE, 'fr', page), 'utf8');
    const b = readFileSync(join(GUIDE, 'en', page), 'utf8');
    assert.deepEqual(headings(b), headings(a), `sections de ${page}`);
    assert.equal(links(b).length, links(a).length, `liens de ${page}`);
  }
});

test('les liens internes du guide et des fiches mènent à un fichier', () => {
  for (const f of [...md(GUIDE), ...md(VALIDATION)]) {
    for (const u of links(readFileSync(f, 'utf8'))) {
      assert.ok(existsSync(resolve(dirname(f), u)), `${relative(ROOT, f)} → ${u}`);
    }
  }
});

test('l’exemple de « Écrire un modèle » se vérifie avec fabweave check', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fabweave-guide-'));
  for (const lang of ['fr', 'en']) {
    const text = readFileSync(join(GUIDE, lang, 'writing-models.md'), 'utf8');
    const example = /```text\n([\s\S]*?)```/.exec(text)?.[1];
    assert.ok(example?.includes('format = "fabweave.model"'), lang);
    const f = join(dir, `${lang}.weave`);
    writeFileSync(f, example);
    execFileSync(BIN, ['check', f], { encoding: 'utf8' });
  }
});

test('chaque modèle du catalogue a sa fiche de validation, au même gabarit', () => {
  const weave = (dir: string): string[] =>
    readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? weave(join(dir, e.name)) : e.name.endsWith('.weave') ? [join(dir, e.name)] : []));
  const all = [...weave('models'), ...weave('motifs')];
  const summary = readFileSync(join(VALIDATION, 'README.md'), 'utf8');
  let shape: string | undefined;
  for (const m of all) {
    const sheet = join(VALIDATION, m.replace(/\.weave$/, '.md'));
    assert.ok(existsSync(sheet), `fiche de ${m}`);
    const text = readFileSync(sheet, 'utf8');
    const form = [...headings(text).slice(1), ...text.split('\n').filter((l) => /^\| [^-]/.test(l)).map((l) => l.split('|')[1].trim())].join(',');
    shape ??= form;
    assert.equal(form, shape, `gabarit de ${m}`);
    assert.ok(summary.includes(`](${m.replace(/\.weave$/, '.md')})`), `${m} dans le tableau`);
  }
  assert.equal(md(VALIDATION).length, all.length + 1, 'aucune fiche orpheline');
});
