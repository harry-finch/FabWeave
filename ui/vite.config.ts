import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

// Le moteur (WebAssembly, `npm run wasm`) tourne dans un Web Worker module :
// aucune API à lancer, l'application est un site statique. Les modèles
// (`../models`) et les profils (`../profiles`) sont importés tels quels : en
// développement, un fichier ajouté ou modifié recharge l'application.

/** Vite ne surveille que `ui/` : sans cela, un `.weave` ajouté dans un
 * nouveau dossier de `models/` n'apparaît qu'au redémarrage. */
const watchCatalogue = (): Plugin => ({
  name: 'fabweave-watch-catalogue',
  configureServer(server) {
    for (const dir of ['../models', '../motifs', '../profiles']) server.watcher.add(fileURLToPath(new URL(dir, import.meta.url)));
  },
});

/**
 * Politique de sécurité du contenu (R-010) : scripts, WebAssembly, Worker,
 * images et polices de l'application seulement ; aucune connexion vers
 * l'extérieur. Styles en ligne permis (Svelte et Vite en injectent). Version
 * construite : IPC de Tauri (`ipc:`, `http://ipc.localhost`) pour le bureau ;
 * développement : WebSocket du rechargement à chaud.
 */
export const policy = (dev: boolean) =>
  [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    `connect-src 'self' ${dev ? 'ws://localhost:5175' : 'ipc: http://ipc.localhost'}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

const contentSecurityPolicy = (): Plugin => {
  let dev = false;
  return {
    name: 'fabweave-csp',
    configResolved(c) {
      dev = c.command === 'serve';
    },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(dev) }, injectTo: 'head-prepend' }],
  };
};

export default defineConfig({
  plugins: [svelte(), watchCatalogue(), contentSecurityPolicy()],
  server: { port: 5175, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 4175 },
  worker: { format: 'es' },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
});
