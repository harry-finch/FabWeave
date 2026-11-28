// Tests de l'interface (R-010) : Chromium sans fenêtre, sur le serveur de
// développement (le moteur WebAssembly doit être construit : `npm run wasm`).
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5175',
    locale: 'fr-FR',
    acceptDownloads: true,
  },
  webServer: {
    command: 'npm run dev -- --strictPort',
    url: 'http://localhost:5175',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
