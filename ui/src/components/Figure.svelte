<script lang="ts">
  // Figure au trait (Hairline) : la monte dans une scène 400 × 320, aux
  // couleurs du thème (`--hairline-*`), et la démonte en sortant. Le pointeur
  // l'anime ; au repos, elle reprend sa forme d'équilibre.
  import { onMount } from 'svelte';
  import HL from '../lib/figure/hairline.js';

  import type { rippleVase } from '../lib/figure/ripple-vase.js';

  type FigureDef = typeof rippleVase;

  let { figure, label }: { figure: FigureDef; label?: string } = $props();
  let stage = $state<HTMLDivElement>();

  onMount(() => {
    HL.inject(document);
    const svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, stage);
    // La lecture du banc d'essai (« relief N ») n'est pas affichée ici.
    const read = { textContent: '' };
    const handle = figure.mount({ stage, svg, read }, figure.range[1]);
    return () => handle.destroy();
  });
</script>

<div bind:this={stage} class="figure" data-hairline={figure.name} role="img" aria-label={label ?? figure.means}></div>

<style>
  .figure {
    width: 100%;
    aspect-ratio: 400 / 320;
    --hairline-plate: var(--bg-panel);
  }

  .figure :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
