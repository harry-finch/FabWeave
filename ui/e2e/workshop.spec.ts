// Scénarios de l'atelier (R-015) : graphe de départ calculé, nœud ajouté et
// relié, code modifié à la main (graphe détaché), erreur soulignée à sa ligne,
// complétion, enregistrement dans Mes modèles.

import { expect, test, type Page } from '@playwright/test';

async function openWorkshop(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Moteur prêt')).toBeVisible();
  await page.getByRole('button', { name: 'Atelier', exact: true }).click();
  await expect(page.locator('.node').first()).toBeVisible();
  // Le vase de départ (90 mm), pas le modèle affiché avant l'atelier.
  await expect(page.getByText(/Z 90 mm/)).toBeVisible();
}

const codeTab = (page: Page) => page.getByRole('radio', { name: 'Code' });
const editor = (page: Page) => page.locator('.cm-content');

test('le graphe de départ se calcule et s’enregistre dans Mes modèles', async ({ page }) => {
  await openWorkshop(page);
  await expect(page.getByRole('button', { name: 'Exporter le G-code' })).toBeEnabled();
  await page.screenshot({ path: 'test-results/atelier-noeuds.png' });
  await page.getByRole('button', { name: 'Enregistrer dans Mes modèles' }).click();
  await expect(page.getByText(/Enregistré dans Mes modèles : vase-de-l-atelier\.weave/)).toBeVisible();
});

test('un nœud ajouté et relié s’écrit dans le code', async ({ page }) => {
  await openWorkshop(page);
  await page.getByRole('button', { name: 'Ajouter un nœud' }).click();
  await page.getByRole('button', { name: 'Ventilateur', exact: true }).click();
  const fan = page.locator('.node', { hasText: 'Ventilateur' });
  await expect(fan).toBeVisible();
  // Relier la suite de « Imprimer » à l'entrée de « Ventilateur ».
  const out = page.locator('.node', { hasText: 'Imprimer' }).locator('[data-out="out"]');
  const into = fan.locator('[data-in="in"]');
  const a = (await out.boundingBox())!;
  const b = (await into.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.wire')).toHaveCount(9);
  await codeTab(page).click();
  await expect(editor(page)).toContainText('path.set_fan(');
});

test('une erreur du script est soulignée à sa ligne, le graphe est détaché', async ({ page }) => {
  await openWorkshop(page);
  await codeTab(page).click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('End');
  await page.keyboard.type('\nlet oups = inconnu(1);');
  await expect(page.locator('.cm-lintRange-error')).toBeVisible();
  await page.getByRole('radio', { name: 'Nœuds' }).click();
  await expect(page.getByText('Le code a été modifié à la main')).toBeVisible();
  await page.getByRole('button', { name: 'Réécrire le code depuis le graphe' }).click();
  await expect(page.getByText('Le code a été modifié à la main')).toBeHidden();
});

test('la complétion propose l’API et les paramètres', async ({ page }) => {
  await openWorkshop(page);
  await codeTab(page).click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('\nheli');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('helix');
  await page.keyboard.press('Escape');
  await page.keyboard.type(' params.');
  await expect(page.locator('.cm-tooltip-autocomplete')).toBeVisible();
  await page.screenshot({ path: 'test-results/atelier-code.png' });
});
