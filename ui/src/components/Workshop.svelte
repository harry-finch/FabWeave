<script lang="ts">
  // Atelier (R-015) : écrire un modèle, en code ou en nœuds, et le voir se
  // calculer à chaque modification. Le brouillon est mémorisé sur le poste ;
  // il s'enregistre dans « Mes modèles » ou s'exporte en `.weave`. Le graphe
  // écrit le code ; un code modifié à la main ne le suit plus, et seul un
  // `.weave` que son graphe réécrit à l'identique se rouvre en nœuds.
  import { Download, FilePlus, Save } from '@lucide/svelte';
  import CodeEditor, { type Mark } from './CodeEditor.svelte';
  import NodeEditor from './NodeEditor.svelte';
  import Segmented from './Segmented.svelte';
  import Disclosure from './Disclosure.svelte';
  import ParamsPanel from './ParamsPanel.svelte';
  import { DRAFT_ID, store } from '../lib/store.svelte';
  import { saveFile } from '../lib/save';
  import { ui } from '../lib/ui.svelte';
  import { t } from '../lib/i18n.svelte';
  import { text } from '../lib/text';
  import { tip } from '../lib/tip';
  import { issueText } from '../lib/issues';
  import { generate, readGraph, starterGraph, type GenError, type Graph } from '../lib/workshop/nodes';
  import type { Issue } from '../lib/types';

  type Tab = 'code' | 'nodes';

  /** Le graphe d'un `.weave`, seulement s'il réécrit ce texte à l'identique. */
  function graphOf(weave: string): Graph | null {
    const g = readGraph(weave);
    const r = g && generate(g);
    return r?.ok && r.text === weave ? g : null;
  }

  const saved = store.draft;
  let graph = $state<Graph>((saved?.graph && (JSON.parse(saved.graph) as Graph)) || starterGraph());
  let code = $state(saved?.text ?? '');
  let tab = $state<Tab>(saved && !saved.graph ? 'code' : 'nodes');
  let genErrors = $state<GenError[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Change à chaque graphe chargé : l'éditeur de nœuds le recadre. */
  let loaded = $state(0);

  const detached = $derived(!!store.draft?.detached);
  const shown = $derived(store.modelId === DRAFT_ID);
  const draftEntry = $derived(store.catalog.find((e) => e.id === DRAFT_ID));

  /** Messages du moteur à leur ligne, quand le brouillon est le modèle affiché. */
  const marks = $derived.by<Mark[]>(() => {
    if (!shown) return [];
    const all: Issue[] = [...(draftEntry?.issues ?? []), ...store.loadIssues, ...(store.frame?.report.issues ?? [])];
    return all
      .filter((i) => i.line && i.severity !== 'info')
      .map((i) => ({ line: i.line!, column: i.column, message: issueText(i, store.model), severity: i.severity === 'error' ? 'error' : 'warning' }));
  });
  const errorNodes = $derived(new Set(genErrors.map((e) => e.node)));

  /** Un nouveau brouillon (graphe de départ) s'il n'y en a pas, puis affiché. */
  $effect(() => {
    if (store.status !== 'ready' || !store.catalog.length) return;
    if (!store.draft) fromGraph(graph);
    else if (!shown && draftEntry) store.select('model', DRAFT_ID);
  });

  function fromGraph(g: Graph) {
    graph = g;
    const r = generate(g);
    if (!r.ok) {
      genErrors = r.errors;
      return;
    }
    genErrors = [];
    code = r.text;
    clearTimeout(timer);
    timer = setTimeout(() => void store.setDraft(r.text, JSON.stringify(g)), 250);
  }

  function editCode(v: string) {
    if (v === code) return;
    code = v;
    clearTimeout(timer);
    timer = setTimeout(() => void store.setDraft(v), 400);
  }

  function changeGraph(g: Graph) {
    if (detached) graph = g;
    else fromGraph(g);
  }

  /** Repart d'un modèle du catalogue : en nœuds s'il a été écrit par un graphe. */
  function startFrom(id: string) {
    const e = store.catalog.find((x) => x.id === id);
    if (!e) return;
    const g = graphOf(e.text);
    clearTimeout(timer);
    genErrors = [];
    code = e.text;
    if (g) graph = g;
    loaded++;
    tab = g ? 'nodes' : 'code';
    void store.setDraft(e.text, g ? JSON.stringify(g) : null);
  }

  function fresh() {
    tab = 'nodes';
    loaded++;
    fromGraph(starterGraph());
  }

  /** Nom de fichier tiré du nom du modèle. */
  const fileName = () => {
    const name = draftEntry?.info ? text(draftEntry.info.meta.name) : t('workshop.title');
    return `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'atelier'}.weave`;
  };

  async function keep() {
    const entry = await store.openFile(fileName(), code);
    ui.toast(entry.info ? t('workshop.kept', { name: entry.file ?? '' }) : t('catalog.openFailed', { name: entry.file ?? '' }));
  }

  async function exportWeave() {
    const r = await saveFile(fileName(), code, 'text/plain');
    if (r.ok) ui.toast(t('workshop.exported', { name: r.name }));
    else if ('error' in r) ui.toast(r.error);
  }

  const sources = $derived(store.catalog.filter((e) => e.source !== 'draft' && e.info));
</script>

<div class="workshop">
  <div class="tools">
    <span class="tabs"><Segmented
      label={t('workshop.mode')}
      value={tab}
      onchange={(v) => (tab = v)}
      options={[
        { id: 'nodes', label: t('workshop.nodes') },
        { id: 'code', label: t('workshop.code') },
      ]}
    /></span>
    <select class="input from" aria-label={t('workshop.startFrom')} value="" onchange={(e) => (startFrom((e.currentTarget as HTMLSelectElement).value), ((e.currentTarget as HTMLSelectElement).value = ''))}>
      <option value="" disabled>{t('workshop.startFrom')}</option>
      {#each sources as e (e.id)}<option value={e.id}>{text(e.info!.meta.name)}</option>{/each}
    </select>
    <button class="btn quiet icon" type="button" aria-label={t('workshop.new')} use:tip={t('workshop.new')} onclick={fresh}><FilePlus size={14} /></button>
    <button class="btn" type="button" disabled={!draftEntry?.info} aria-label={t('workshop.keep')} use:tip={t('workshop.keepHint')} onclick={() => void keep()}><Save size={13} />{t('workshop.keepShort')}</button>
    <button class="btn quiet icon" type="button" aria-label={t('workshop.export')} use:tip={t('workshop.export')} onclick={() => void exportWeave()}><Download size={14} /></button>
  </div>

  {#if tab === 'nodes' && detached}
    <div class="note warn" role="status">
      <span>{t('workshop.detached')}</span>
      <button class="btn" type="button" onclick={() => fromGraph(graph)}>{t('workshop.rewrite')}</button>
    </div>
  {/if}
  {#if tab === 'nodes' && genErrors.length}
    <ul class="note bad" role="alert">
      {#each genErrors as e, k (k)}<li>{t(`workshop.gen.${e.code}`, { port: e.port ?? '' })}</li>{/each}
    </ul>
  {/if}

  <div class="editor">
    {#if tab === 'nodes'}
      {#key loaded}<NodeEditor {graph} errors={errorNodes} onchange={changeGraph} />{/key}
    {:else}
      <CodeEditor value={code} onchange={editCode} {marks} />
    {/if}
  </div>

  {#if store.model && shown && store.model.params.length}
    <div class="params">
      <Disclosure id="workshop-params" label={t('model.params')}>
        <ParamsPanel
          params={store.model.params}
          values={store.current}
          issues={[...store.loadIssues, ...(store.frame?.report.issues ?? [])]}
          onchange={(id, v) => store.setValue(id, v)}
          onreset={(id) => store.reset(id)}
          onbegin={() => store.begin()}
          onend={() => store.end()}
        />
      </Disclosure>
    </div>
  {/if}
</div>

<style>
  .workshop {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    padding: var(--s3);
    gap: var(--s2);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--s2);
  }

  .tabs {
    flex: none;
    width: 140px;
  }

  .from {
    flex: 1 1 160px;
    min-width: 0;
  }

  .editor {
    flex: 1;
    min-height: 0;
  }

  .note {
    display: flex;
    align-items: center;
    gap: var(--s2);
    margin: 0;
    padding: 6px var(--s2);
    border-radius: var(--radius);
    font-size: var(--fs-sm);
  }

  .note span {
    flex: 1;
  }

  .note.warn {
    background: var(--warning-tint);
    color: var(--warning);
  }

  .note.bad {
    flex-direction: column;
    align-items: flex-start;
    padding-left: var(--s4);
    background: var(--danger-tint);
    color: var(--danger);
  }

  .params {
    max-height: 38vh;
    overflow-y: auto;
  }
</style>
