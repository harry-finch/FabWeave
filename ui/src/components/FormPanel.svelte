<script lang="ts">
  // Forme habillée par un motif (R-012) : volume importé (STL, 3MF) avec son
  // axe vertical, ou forme paramétrique (silhouette, section, torsion) ;
  // mesures et pente la plus forte ; « Retirer ».
  import { Box, Trash2 } from '@lucide/svelte';
  import Segmented from './Segmented.svelte';
  import Field from './Field.svelte';
  import NumField from './NumField.svelte';
  import CurveField from './CurveField.svelte';
  import { store } from '../lib/store.svelte';
  import { t } from '../lib/i18n.svelte';
  import { fmtLength, lengthUnit, num } from '../lib/format';
  import { ui } from '../lib/ui.svelte';
  import type { ParamDef, ParamForm } from '../lib/types';

  let { onopen }: { onopen: () => void } = $props();

  const SECTIONS = ['round', 'faceted', 'petal', 'star', 'fluted', 'flower', 'teeth', 'drop'] as const;
  let param = $state<ParamForm>({ profile: [[30, 0], [40, 40], [28, 90]], section: 'round', sides: 8, depth: 0.15, twist: 0 });
  const profileDef: Extract<ParamDef, { type: 'curve' }> = {
    type: 'curve',
    label: { fr: 'Silhouette', en: 'Silhouette' },
    advanced: false,
    default: [[30, 0], [40, 40], [28, 90]],
    min: [8, 0],
    max: [110, 250],
    points: [2, 16],
    smooth: true,
  };

  const apply = () => void store.setFormParam($state.snapshot(param) as ParamForm, t('form.param'));
  const dims = (v: number[]) => `${v.map((x) => fmtLength(x, ui.units, 0)).join(' × ')} ${lengthUnit(ui.units)}`;
</script>

{#if store.form}
  <dl class="metrics">
    <dt>{t('form.source')}</dt>
    <dd>{store.form.kind === 'mesh' ? store.formName : t('form.param')}</dd>
    <dt>{t('form.size')}</dt>
    <dd class="tabular">{dims([store.form.size[0], store.form.size[1], store.form.height])}</dd>
    {#if store.form.ms !== undefined}
      <dt>{t('form.sliced')}</dt>
      <dd class="tabular">{num(store.form.ms)} ms</dd>
    {/if}
    <dt>{t('form.overhang')}</dt>
    <dd class="tabular" class:warn={store.form.max_overhang > 45}>{num(store.form.max_overhang)}°</dd>
  </dl>
  {#if store.form.kind === 'mesh'}
    <Field label={t('form.axis')} hint={t('form.axisHint')}>
      <Segmented
        label={t('form.axis')}
        value={store.formAxis}
        onchange={(v) => void store.setFormAxis(v)}
        options={['z', 'x', 'y', '-z'].map((a) => ({ id: a, label: a.toUpperCase() }))}
      />
    </Field>
  {/if}
  <div class="row">
    <button class="btn" type="button" onclick={onopen}><Box size={13} />{t('form.replace')}</button>
    <button class="btn quiet" type="button" onclick={() => void store.clearForm()}><Trash2 size={13} />{t('form.remove')}</button>
  </div>
{:else}
  <p class="note">{t('form.none')}</p>
  <button class="btn" type="button" onclick={onopen}><Box size={13} />{t('form.open')}</button>
{/if}

{#if !store.form || store.form.kind === 'param'}
  <p class="sub">{t('form.paramTitle')}</p>
  <CurveField def={profileDef} value={param.profile} modified={false} onchange={(p) => (param.profile = p)} onreset={() => (param.profile = profileDef.default)} onend={apply} />
  <Field label={t('form.section')}>
    <select class="input select" value={param.section} onchange={(e) => ((param.section = (e.currentTarget as HTMLSelectElement).value), apply())}>
      {#each SECTIONS as s (s)}<option value={s}>{t(`form.sections.${s}`)}</option>{/each}
    </select>
  </Field>
  <NumField label={t('form.sides')} value={param.sides} kind="count" decimals={0} onchange={(v) => ((param.sides = v), apply())} />
  <NumField label={t('form.depth')} value={param.depth * 100} kind="percent" unit="%" decimals={0} onchange={(v) => ((param.depth = v / 100), apply())} />
  <NumField label={t('form.twist')} value={param.twist} kind="angle" decimals={0} onchange={(v) => ((param.twist = v), apply())} />
  <button class="btn" type="button" onclick={apply}>{t('form.useParam')}</button>
{/if}

<style>
  .row {
    display: flex;
    gap: var(--s2);
  }

  .note,
  .sub {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--fs-sm);
  }

  .sub {
    margin-top: var(--s2);
  }

  .select {
    width: 100%;
  }

  dd.warn {
    color: var(--warning);
  }
</style>
