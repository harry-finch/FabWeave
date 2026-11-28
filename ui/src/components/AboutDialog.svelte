<script lang="ts">
  // À propos (R-019) : la figure de FabWeave, la version, la licence et les
  // crédits ; liens vers le dépôt et le guide.
  import Dialog from './Dialog.svelte';
  import Figure from './Figure.svelte';
  import { rippleVase } from '../lib/figure/ripple-vase.js';
  import { t } from '../lib/i18n.svelte';
  import { APP_NAME } from '../lib/app';

  let { version, onclose }: { version: string; onclose: () => void } = $props();
  const REPO = 'https://github.com/harry-finch/FabWeave';
</script>

<Dialog title={t('about.title', { app: APP_NAME })} width={460} {onclose}>
  <Figure figure={rippleVase} label={t('about.figure')} />
  <p class="lead"><strong>{APP_NAME}</strong> — {t('app.tagline')}</p>
  <dl class="metrics">
    <dt>{t('about.version')}</dt>
    <dd class="tabular">{version || '—'}</dd>
    <dt>{t('about.license')}</dt>
    <dd>GPL-3.0-or-later</dd>
  </dl>
  <p class="note">{t('about.credits')}</p>
  <p class="links">
    <a href={REPO} target="_blank" rel="noreferrer">{t('about.repo')}</a>
    ·
    <a href={`${REPO}/tree/main/docs/guide`} target="_blank" rel="noreferrer">{t('about.guide')}</a>
  </p>
</Dialog>

<style>
  .lead {
    margin: var(--s2) 0;
    color: var(--text-secondary);
  }

  .note {
    margin: var(--s2) 0;
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }

  .links {
    margin: 0;
    font-size: var(--fs-sm);
  }
</style>
