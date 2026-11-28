// Scénarios de l'interface (R-010) : ce qu'un utilisateur fait, vérifié dans
// un vrai navigateur. Pas de sélecteur de fichier du navigateur : les
// exports passent par Téléchargements, interceptés ici.

import { expect, test, type Page } from '@playwright/test';

const csp: string[] = [];

test.beforeEach(async ({ page }) => {
  csp.length = 0;
  page.on('console', (m) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) csp.push(m.text());
  });
  await page.addInitScript(() => {
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
});

test.afterEach(() => {
  expect(csp, 'aucune violation de la CSP').toEqual([]);
});

/** Ouvre l'application et attend un premier calcul. */
async function ready(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Moteur prêt')).toBeVisible();
  await expect(page.getByText(/Calcul \d/)).toBeVisible();
}

const exportButton = (page: Page) => page.getByRole('button', { name: 'Exporter le G-code' });

/** Exporte et rend le texte du fichier téléchargé. */
async function exportGcode(page: Page): Promise<string> {
  const [dl] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
  const path = await dl.path();
  return (await import('node:fs')).readFileSync(path!, 'utf8');
}

const WEAVE = `format = "fabweave.model"
version = 1
[meta]
name = { fr = "Essai e2e", en = "e2e test" }
category = { fr = "Essais", en = "Tests" }
[params.radius]
type = "float"
label = { fr = "Rayon", en = "Radius" }
unit = "mm"
default = 15
min = 5
max = 40
---
let path = new_path();
path.set_speed(20);
let wall = helix(0, 0, printer.first_layer_height, params.radius, params.radius, 0, 20, printer.layer_height, 90);
path.travel_to(wall);
path.print_points(wall, 0.6, printer.layer_height);
path
`;

const fileInput = (page: Page) => page.locator('input[type=file][accept*=".gcode"]');

test('calcule et exporte un G-code avec son projet', async ({ page }) => {
  await ready(page);
  const g = await exportGcode(page);
  expect(g).toContain('G1 ');
  expect(g).toContain('M83');
  expect(g).toContain('; fabweave.project begin');
});

test('un paramètre modifié change le G-code exporté', async ({ page }) => {
  await ready(page);
  await fileInput(page).setInputFiles({ name: 'essai.weave', mimeType: 'text/plain', buffer: Buffer.from(WEAVE) });
  await expect(page.getByText('Modèle ouvert : essai.weave')).toBeVisible();
  const before = await exportGcode(page);
  const field = page.getByLabel('Rayon', { exact: true });
  await field.fill('30');
  await field.press('Enter');
  const after = await exportGcode(page);
  expect(after).toContain('; param radius = 30');
  expect(after).not.toEqual(before);
});

test("l'export suit le dernier profil choisi", async ({ page }) => {
  await ready(page);
  await page.locator('select').filter({ has: page.locator('option[value="prusa_core_one"]') }).selectOption('prusa_core_one');
  const g = await exportGcode(page);
  expect(g).toContain('; printer = Prusa CORE One');
});

test('un projet enregistré se rouvre', async ({ page }) => {
  await ready(page);
  await fileInput(page).setInputFiles({ name: 'essai.weave', mimeType: 'text/plain', buffer: Buffer.from(WEAVE) });
  await page.getByLabel('Rayon', { exact: true }).fill('22');
  await page.getByLabel('Rayon', { exact: true }).press('Enter');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('ControlOrMeta+s')]);
  const project = (await import('node:fs')).readFileSync((await dl.path())!, 'utf8');
  expect(JSON.parse(project).format).toBe('fabweave.project');
  await page.getByRole('button', { name: 'Fichier' }).click();
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await expect(page.getByLabel('Rayon', { exact: true })).toHaveValue(/15/);
  await fileInput(page).setInputFiles({ name: 'essai.fabweave.json', mimeType: 'application/json', buffer: Buffer.from(project) });
  await expect(page.getByText('Projet ouvert : essai.fabweave.json')).toBeVisible();
  await expect(page.getByLabel('Rayon', { exact: true })).toHaveValue(/22/);
});

test('la bibliothèque exportée se réimporte sur un poste vide', async ({ page }) => {
  await ready(page);
  await fileInput(page).setInputFiles({ name: 'essai.weave', mimeType: 'text/plain', buffer: Buffer.from(WEAVE) });
  await page.getByRole('button', { name: 'Fichier' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter ma bibliothèque' }).click()]);
  const lib = (await import('node:fs')).readFileSync((await dl.path())!, 'utf8');
  expect(JSON.parse(lib).models).toHaveLength(1);
  await page.evaluate(() => localStorage.clear());
  await ready(page);
  await fileInput(page).setInputFiles({ name: 'bibliotheque.fabweave-library.json', mimeType: 'application/json', buffer: Buffer.from(lib) });
  await expect(page.getByText(/Bibliothèque importée : 1 modèles/)).toBeVisible();
});

test('un stockage plein est signalé', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.includes('user-models')) throw new DOMException('plein', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await ready(page);
  await fileInput(page).setInputFiles({ name: 'essai.weave', mimeType: 'text/plain', buffer: Buffer.from(WEAVE) });
  await expect(page.getByText(/Non enregistré sur ce poste/)).toBeVisible();
});

test('une panne du moteur se signale et se relance', async ({ page }) => {
  await page.route('**/*.wasm', (r) => r.abort());
  await page.goto('/');
  await expect(page.getByText(/Le moteur de calcul s’est arrêté/)).toBeVisible();
  await expect(exportButton(page)).toBeDisabled();
  await page.unroute('**/*.wasm');
  await page.getByRole('button', { name: 'Relancer le moteur' }).click();
  await expect(page.getByText('Moteur prêt')).toBeVisible();
  await expect(page.getByText(/Calcul \d/)).toBeVisible();
  expect(await exportGcode(page)).toContain('G1 ');
});

test('la CSP bloque une connexion vers l’extérieur', async ({ page }) => {
  await ready(page);
  const blocked = await page.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return false;
    } catch {
      return true;
    }
  });
  expect(blocked).toBe(true);
  csp.length = 0; // la violation attendue de ce test
});

test('À propos montre la figure dans les deux thèmes', async ({ page }) => {
  await ready(page);
  for (const theme of ['Thème sombre', 'Thème clair']) {
    await page.getByRole('radio', { name: theme }).click();
    await page.getByRole('button', { name: 'Fichier' }).click();
    await page.getByRole('button', { name: 'À propos de FabWeave' }).click();
    const figure = page.locator('[data-hairline="ripple-vase"] svg');
    await expect(figure).toBeVisible();
    expect(await figure.locator('path, polygon, polyline, circle').count()).toBeGreaterThan(10);
    await expect(page.getByText('GPL-3.0-or-later')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(figure).toHaveCount(0);
  }
});
