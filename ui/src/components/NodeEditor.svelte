<script lang="ts">
  // Éditeur de nœuds de l'atelier (R-015). Mise en page fixe : en-tête de
  // 26 px, une ligne de 24 px par propriété, entrée et sortie, si bien que la
  // position d'un port se calcule sans mesurer la page. Glisser un nœud ou le
  // fond (déplacement), molette (zoom), tirer d'une sortie vers une entrée
  // compatible (fil), cliquer un fil (le retirer). Les actions s'enchaînent
  // par leurs fils « suite » depuis Départ.
  import { Plus, Scan, X } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { tip } from '../lib/tip';
  import Popover from './Popover.svelte';
  import { i18n, t } from '../lib/i18n.svelte';
  import { compatible, makeNode, NODE_BY_TYPE, NODES, type Category, type Graph, type GraphNode, type PortDef, type PortType } from '../lib/workshop/nodes';

  let { graph, errors = new Set<string>(), onchange }: { graph: Graph; errors?: Set<string>; onchange: (g: Graph) => void } = $props();

  const W = 210;
  const HEAD = 26;
  const ROW = 24;
  const CATS: Category[] = ['input', 'machine', 'math', 'logic', 'points', 'transform', 'shape', 'fill', 'action'];

  let pan = $state({ x: 20, y: 20 });
  let zoom = $state(1);
  let canvas = $state<HTMLDivElement>();
  let drag: { kind: 'node'; id: string; dx: number; dy: number } | { kind: 'pan'; x: number; y: number; px: number; py: number } | { kind: 'wire'; node: string; port: string; type: PortType } | null = null;
  let pointer = $state({ x: 0, y: 0 });
  let wiring = $state<{ node: string; port: string } | null>(null);

  const label = (l: { fr: string; en: string }) => (i18n.locale === 'fr' ? l.fr : l.en);
  const def = (nd: GraphNode) => NODE_BY_TYPE[nd.type];
  const dataInputs = (nd: GraphNode) => def(nd).inputs.filter((p) => p.type !== 'flow');
  const flowIn = (nd: GraphNode) => def(nd).inputs.some((p) => p.type === 'flow');
  const height = (nd: GraphNode) => HEAD + ROW * ((def(nd).props?.length ?? 0) + dataInputs(nd).length + def(nd).outputs.length) + 6;

  /** Position d'un port dans le repère du graphe. */
  function portPos(nd: GraphNode, port: string, side: 'in' | 'out'): [number, number] {
    const d = def(nd);
    if (side === 'in') {
      if (port === 'in') return [nd.x, nd.y + HEAD / 2];
      const k = dataInputs(nd).findIndex((p) => p.id === port);
      return [nd.x, nd.y + HEAD + ROW * ((d.props?.length ?? 0) + k) + ROW / 2];
    }
    const k = d.outputs.findIndex((p) => p.id === port);
    return [nd.x + W, nd.y + HEAD + ROW * ((d.props?.length ?? 0) + dataInputs(nd).length + k) + ROW / 2];
  }

  const curve = ([x1, y1]: number[], [x2, y2]: number[]) => {
    const c = Math.max(40, Math.abs(x2 - x1) / 2);
    return `M${x1},${y1} C${x1 + c},${y1} ${x2 - c},${y2} ${x2},${y2}`;
  };

  const connected = (nd: GraphNode, port: string) => graph.wires.some((w) => w.to.node === nd.id && w.to.port === port);
  const outType = (nodeId: string, port: string) => NODE_BY_TYPE[graph.nodes.find((x) => x.id === nodeId)?.type ?? '']?.outputs.find((o) => o.id === port)?.type;

  const toGraph = (e: PointerEvent | WheelEvent) => {
    const r = canvas!.getBoundingClientRect();
    return { x: (e.clientX - r.left - pan.x) / zoom, y: (e.clientY - r.top - pan.y) / zoom };
  };

  /** Cadre tout le graphe dans la zone (sans grossir au-delà de 1). */
  function fit() {
    if (!canvas || !graph.nodes.length) return;
    const r = canvas.getBoundingClientRect();
    const x0 = Math.min(...graph.nodes.map((nd) => nd.x));
    const y0 = Math.min(...graph.nodes.map((nd) => nd.y));
    const x1 = Math.max(...graph.nodes.map((nd) => nd.x + W));
    const y1 = Math.max(...graph.nodes.map((nd) => nd.y + height(nd)));
    zoom = Math.min(1, Math.max(0.4, Math.min((r.width - 32) / (x1 - x0), (r.height - 32) / (y1 - y0))));
    pan = { x: 16 - x0 * zoom, y: 16 - y0 * zoom };
  }

  onMount(fit);

  function commit(next: Graph) {
    onchange(next);
  }

  function down(e: PointerEvent) {
    const el = e.target as HTMLElement;
    if (el.closest('input, select, button')) return;
    const out = el.closest<HTMLElement>('[data-out]');
    const head = el.closest<HTMLElement>('[data-head]');
    canvas!.setPointerCapture(e.pointerId);
    if (out) {
      const node = out.dataset.node!;
      const port = out.dataset.out!;
      drag = { kind: 'wire', node, port, type: outType(node, port)! };
      wiring = { node, port };
      pointer = toGraph(e);
    } else if (head) {
      const nd = graph.nodes.find((x) => x.id === head.dataset.head)!;
      const p = toGraph(e);
      drag = { kind: 'node', id: nd.id, dx: p.x - nd.x, dy: p.y - nd.y };
    } else {
      drag = { kind: 'pan', x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    }
  }

  function move(e: PointerEvent) {
    if (!drag) return;
    if (drag.kind === 'pan') pan = { x: drag.px + e.clientX - drag.x, y: drag.py + e.clientY - drag.y };
    else if (drag.kind === 'node') {
      const p = toGraph(e);
      const d = drag;
      graph = { ...graph, nodes: graph.nodes.map((nd) => (nd.id === d.id ? { ...nd, x: Math.round(p.x - d.dx), y: Math.round(p.y - d.dy) } : nd)) };
    } else pointer = toGraph(e);
  }

  function up(e: PointerEvent) {
    const d = drag;
    drag = null;
    wiring = null;
    if (!d) return;
    if (d.kind === 'node') commit(graph);
    if (d.kind !== 'wire') return;
    const target = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-in]');
    if (!target) return;
    const toNode = graph.nodes.find((x) => x.id === target.dataset.node);
    const port = toNode && def(toNode).inputs.find((p) => p.id === target.dataset.in);
    if (!toNode || !port || toNode.id === d.node || !compatible(d.type, port)) return;
    // Une entrée reçoit un seul fil ; une sortie « suite » n'en donne qu'un.
    let wires = graph.wires.filter((w) => !(w.to.node === toNode.id && w.to.port === port.id));
    if (d.type === 'flow') wires = wires.filter((w) => !(w.from.node === d.node && w.from.port === d.port));
    commit({ ...graph, wires: [...wires, { from: { node: d.node, port: d.port }, to: { node: toNode.id, port: port.id } }] });
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const before = toGraph(e);
    zoom = Math.min(1.6, Math.max(0.4, zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
    const r = canvas!.getBoundingClientRect();
    pan = { x: e.clientX - r.left - before.x * zoom, y: e.clientY - r.top - before.y * zoom };
  }

  function add(type: string) {
    const r = canvas!.getBoundingClientRect();
    const id = `n${Math.max(0, ...graph.nodes.map((x) => Number(x.id.replace(/\D/g, '')) || 0)) + 1}`;
    commit({ ...graph, nodes: [...graph.nodes, makeNode(type, id, Math.round((r.width / 2 - pan.x) / zoom - W / 2), Math.round((r.height / 3 - pan.y) / zoom))] });
  }

  function remove(id: string) {
    commit({ ...graph, nodes: graph.nodes.filter((x) => x.id !== id), wires: graph.wires.filter((w) => w.from.node !== id && w.to.node !== id) });
  }

  function setValue(nd: GraphNode, port: PortDef, raw: string | boolean) {
    const v = port.type === 'num' ? Number(String(raw).replace(',', '.')) : raw;
    commit({ ...graph, nodes: graph.nodes.map((x) => (x.id === nd.id ? { ...x, values: { ...x.values, [port.id]: v } } : x)) });
  }

  function setProp(nd: GraphNode, id: string, v: string | number | boolean) {
    commit({ ...graph, nodes: graph.nodes.map((x) => (x.id === nd.id ? { ...x, props: { ...x.props, [id]: v } } : x)) });
  }
</script>

<div class="nodes">
  <div class="bar">
    <Popover label={t('workshop.addNode')} width={260}>
      {#snippet trigger({ open, toggle })}
        <button class="btn" class:open type="button" onclick={toggle}><Plus size={13} />{t('workshop.addNode')}</button>
      {/snippet}
      {#snippet content({ close })}
        <div class="palette">
          {#each CATS as cat (cat)}
            <div class="cat">{t(`workshop.cats.${cat}`)}</div>
            {#each NODES.filter((d) => d.cat === cat && d.type !== 'start') as d (d.type)}
              <button class="row" type="button" onclick={() => (close(), add(d.type))}>{label(d.title)}</button>
            {/each}
          {/each}
        </div>
      {/snippet}
    </Popover>
    <button class="btn quiet icon" type="button" aria-label={t('workshop.fit')} use:tip={t('workshop.fit')} onclick={fit}><Scan size={14} /></button>
    <span class="hint">{t('workshop.nodesHint')}</span>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="canvas" bind:this={canvas} onpointerdown={down} onpointermove={move} onpointerup={up} onwheel={wheel}>
    <div class="world" style:transform="translate({pan.x}px, {pan.y}px) scale({zoom})">
      <svg class="wires" width="4000" height="4000">
        {#each graph.wires as w, k (k)}
          {@const a = graph.nodes.find((x) => x.id === w.from.node)}
          {@const b = graph.nodes.find((x) => x.id === w.to.node)}
          {#if a && b}
            {@const d = curve(portPos(a, w.from.port, 'out'), portPos(b, w.to.port, 'in'))}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <g class="wire" class:flow={outType(w.from.node, w.from.port) === 'flow'} onclick={() => commit({ ...graph, wires: graph.wires.filter((_, j) => j !== k) })}>
              <path class="hit" {d} />
              <path class="line" {d} />
            </g>
          {/if}
        {/each}
        {#if wiring}
          {@const a = graph.nodes.find((x) => x.id === wiring!.node)}
          {#if a}<path class="line pending" d={curve(portPos(a, wiring.port, 'out'), [pointer.x, pointer.y])} />{/if}
        {/if}
      </svg>
      {#each graph.nodes as nd (nd.id)}
        {@const d = def(nd)}
        {#if d}
          <div class="node" class:bad={errors.has(nd.id)} class:action={d.cat === 'action'} style:left="{nd.x}px" style:top="{nd.y}px" style:width="{W}px" style:height="{height(nd)}px">
            <div class="head" data-head={nd.id}>
              {#if flowIn(nd)}<span class="dot in flow" data-in="in" data-node={nd.id}></span>{/if}
              <span class="title">{label(d.title)}</span>
              {#if nd.type !== 'start'}<button class="del" type="button" aria-label={t('workshop.removeNode')} onclick={() => remove(nd.id)}><X size={11} /></button>{/if}
            </div>
            {#each d.props ?? [] as pd (pd.id)}
              <label class="r">
                <span class="l">{label(pd.label)}</span>
                {#if pd.kind === 'choice'}
                  <select class="input" value={String(nd.props[pd.id])} onchange={(e) => setProp(nd, pd.id, (e.currentTarget as HTMLSelectElement).value)}>
                    {#each pd.options ?? [] as o (o)}<option value={o}>{o}</option>{/each}
                  </select>
                {:else if pd.kind === 'bool'}
                  <input type="checkbox" checked={!!nd.props[pd.id]} onchange={(e) => setProp(nd, pd.id, (e.currentTarget as HTMLInputElement).checked)} />
                {:else}
                  <input class="input" value={String(nd.props[pd.id] ?? '')} onchange={(e) => setProp(nd, pd.id, pd.kind === 'num' ? Number((e.currentTarget as HTMLInputElement).value.replace(',', '.')) : (e.currentTarget as HTMLInputElement).value)} />
                {/if}
              </label>
            {/each}
            {#each dataInputs(nd) as ip (ip.id)}
              <div class="r">
                <span class="dot in" class:wanted={wiring && compatible(outType(wiring.node, wiring.port) ?? 'flow', ip)} data-in={ip.id} data-node={nd.id}></span>
                <span class="l">{label(ip.label)}</span>
                {#if !connected(nd, ip.id) && (ip.type === 'num' || ip.type === 'text')}
                  <input class="input small" value={String(nd.values[ip.id] ?? ip.default ?? '')} onchange={(e) => setValue(nd, ip, (e.currentTarget as HTMLInputElement).value)} />
                {:else if !connected(nd, ip.id) && ip.type === 'bool'}
                  <input type="checkbox" checked={!!(nd.values[ip.id] ?? ip.default)} onchange={(e) => setValue(nd, ip, (e.currentTarget as HTMLInputElement).checked)} />
                {/if}
              </div>
            {/each}
            {#each d.outputs as op (op.id)}
              <div class="r out">
                <span class="l">{label(op.label)}</span>
                <span class="dot outp" class:flow={op.type === 'flow'} data-out={op.id} data-node={nd.id}></span>
              </div>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
  </div>
</div>

<style>
  .nodes {
    display: grid;
    grid-template-rows: auto 1fr;
    height: 100%;
    min-height: 0;
    gap: var(--s2);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: var(--s2);
  }

  .hint {
    color: var(--text-muted);
    font-size: var(--fs-xs);
  }

  .palette {
    max-height: 420px;
    overflow-y: auto;
  }

  .cat {
    padding: 6px var(--s2) 2px;
    color: var(--text-muted);
    font-size: var(--fs-xs);
    text-transform: uppercase;
  }

  .row {
    display: block;
    width: 100%;
    padding: 4px var(--s2);
    border: 0;
    border-radius: var(--radius);
    background: none;
    color: var(--text-primary);
    text-align: left;
  }

  .row:hover {
    background: var(--bg-hover);
  }

  .canvas {
    position: relative;
    overflow: hidden;
    min-height: 0;
    background: var(--bg-workspace);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    touch-action: none;
    cursor: grab;
  }

  .world {
    position: absolute;
    inset: 0 auto auto 0;
    transform-origin: 0 0;
  }

  .wires {
    position: absolute;
    inset: 0;
    overflow: visible;
    pointer-events: none;
  }

  .wire {
    pointer-events: stroke;
    cursor: pointer;
  }

  .hit {
    fill: none;
    stroke: transparent;
    stroke-width: 10;
  }

  .line {
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }

  .wire.flow .line {
    stroke: var(--accent);
    stroke-width: 2;
  }

  .wire:hover .line {
    stroke: var(--danger);
  }

  .pending {
    stroke-dasharray: 4 3;
  }

  .node {
    position: absolute;
    background: var(--bg-panel);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-pop);
    font-size: var(--fs-xs);
    cursor: default;
  }

  .node.action .head {
    background: var(--accent-tint);
  }

  .node.bad {
    border-color: var(--danger);
  }

  .head {
    position: relative;
    display: flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 6px 0 12px;
    border-bottom: 1px solid var(--border);
    cursor: move;
  }

  .title {
    flex: 1;
    font-weight: 600;
    color: var(--text-primary);
  }

  .del {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--text-muted);
  }

  .del:hover {
    color: var(--danger);
  }

  .r {
    position: relative;
    display: flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px 0 12px;
  }

  .r.out {
    justify-content: flex-end;
  }

  .l {
    flex: 1;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .r.out .l {
    text-align: right;
  }

  .input {
    width: 84px;
    height: 20px;
    font-size: var(--fs-xs);
  }

  .input.small {
    width: 64px;
  }

  .dot {
    position: absolute;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--bg-control);
    border: 1.5px solid var(--text-muted);
    top: 50%;
    transform: translate(-50%, -50%);
  }

  .dot.in {
    left: 0;
  }

  .dot.outp {
    left: 100%;
    cursor: crosshair;
  }

  .dot.flow {
    border-color: var(--accent);
    border-radius: 2px;
  }

  .dot.wanted {
    background: var(--accent);
    border-color: var(--accent);
  }
</style>
