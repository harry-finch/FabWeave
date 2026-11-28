// Enregistrer un fichier produit (G-code, paquet, image, profil) : on
// demande toujours où (R-026).
// - Bureau : dialogue natif ouvert dans le dernier dossier d'export (mémorisé
//   sur le poste), écriture atomique des octets.
// - Web : sélecteur de fichier du navigateur quand il existe
//   (`showSaveFilePicker`, Chrome et Edge) ; sinon Téléchargements.

import { baseName, desktop } from './desktop';
import { storageKey } from './app';
import { write } from './storage.svelte';

const DIR_KEY = storageKey('export-dir.v1');

export type Saved = { ok: true; name: string } | { ok: false; cancelled: true } | { ok: false; error: string };

/** Dossier d'un chemin (séparateurs macOS, Linux et Windows). */
const dirName = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Picker = (o: { suggestedName: string; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<{
  createWritable(): Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }>;
  name: string;
}>;

/** Enregistre `data` sous un nom proposé ; `type` : type MIME. */
export async function saveFile(name: string, data: string | Uint8Array, type: string): Promise<Saved> {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  if (desktop) {
    let dir: string | null = null;
    try {
      dir = localStorage.getItem(DIR_KEY);
    } catch {
      /* pas de dossier mémorisé */
    }
    const path = await desktop.pickSave(name, ext, dir);
    if (!path) return { ok: false, cancelled: true };
    try {
      await desktop.writeBytes(path, typeof data === 'string' ? new TextEncoder().encode(data) : data);
    } catch (e) {
      return { ok: false, error: `${baseName(path)} : ${String(e)}` };
    }
    write(DIR_KEY, dirName(path));
    return { ok: true, name: baseName(path) };
  }
  const picker = (globalThis as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
  if (picker) {
    try {
      const h = await picker({ suggestedName: name, types: ext ? [{ description: ext.toUpperCase(), accept: { [type]: [`.${ext}`] } }] : undefined });
      const w = await h.createWritable();
      await w.write(data as BlobPart);
      await w.close();
      return { ok: true, name: h.name };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { ok: false, cancelled: true };
      // Sélecteur refusé (cadre, permissions) : on retombe sur Téléchargements.
    }
  }
  download(name, data as BlobPart, type);
  return { ok: true, name };
}
