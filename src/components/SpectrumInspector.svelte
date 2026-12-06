<script lang="ts">
    import { onDestroy, onMount } from 'svelte';
    import SpectrumPlot from './SpectrumPlot.svelte';
    import { blackbodyFitOutOfRange, fitBlackbodyTemperature } from '../lib/blackbodyFit';
    import { SOLAR_SPECTRUM, WAVELENGTHS } from '../lib/fireCloud';
    import { spectralFeatureAt } from '../lib/spectralFeatures';
    import { t } from '../lib/i18n';

    export let spectrum: number[] = [];
    export let gradientId = 'spectrum-rainbow';
    export let fill = false;

    let plotEl: HTMLDivElement;
    let hover: { index: number; x: number } | null = null;
    let lastSpectrum: number[] | null = null;

    $: if (spectrum !== lastSpectrum) {
        lastSpectrum = spectrum;
        hover = null;
    }

    $: blackbodyTemperature = spectrum.length
        ? fitBlackbodyTemperature(spectrum)
        : 0;
    $: blackbodyOutOfRange = blackbodyFitOutOfRange(blackbodyTemperature);

    $: hoverValues =
        hover && spectrum.length
            ? (() => {
                  const intensity = spectrum[hover.index] ?? 0;
                  const incident = SOLAR_SPECTRUM[hover.index] ?? 0;
                  const nm = WAVELENGTHS[hover.index] ?? 0;
                  return {
                      nm,
                      intensity,
                      ratio: incident > 0 ? intensity / incident : 0,
                      feature: spectralFeatureAt(nm),
                  };
              })()
            : null;

    const pointerAt = (event: PointerEvent) => {
        if (!plotEl) return;
        const rect = plotEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const index = Math.round(fraction * Math.max(0, WAVELENGTHS.length - 1));
        return { index, x: fraction * 280 };
    };

    const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        const next = pointerAt(event);
        if (next) hover = next;
    };

    const onPointerDown = (event: PointerEvent) => {
        const next = pointerAt(event);
        if (next) hover = next;
    };

    const onPointerLeave = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        hover = null;
    };

    const onOutsidePointer = (event: PointerEvent) => {
        if (!plotEl || !(event.target instanceof Node) || plotEl.contains(event.target)) return;
        hover = null;
    };

    onMount(() => document.addEventListener('pointerdown', onOutsidePointer));
    onDestroy(() => document.removeEventListener('pointerdown', onOutsidePointer));
</script>

<div
    bind:this={plotEl}
    class="spectrum-plot"
    class:fill
    on:pointermove={onPointerMove}
    on:pointerdown={onPointerDown}
    on:pointerleave={onPointerLeave}
>
    <SpectrumPlot
        {spectrum}
        {gradientId}
        {fill}
        cursorX={hover?.x ?? null}
    />
    <div class="spectrum-bb" title={t('黑体辐射温度')}>
        {#if blackbodyOutOfRange}
            T_bb：{t('超出拟合范围')}
        {:else}
            T_bb = {blackbodyTemperature} K
        {/if}
    </div>
    {#if hoverValues}
        <div class="spectrum-hover">
            <b>{hoverValues.nm} nm</b>
            {#if hoverValues.feature}
                <span
                    class:line={hoverValues.feature.kind === 'line'}
                    class:band={hoverValues.feature.kind === 'band'}
                >{t(hoverValues.feature.label)}</span>
            {/if}
            <span>I = {hoverValues.intensity.toPrecision(3)}</span>
            <span>I/I₀ = {hoverValues.ratio < 0.01 && hoverValues.ratio > 0
                ? hoverValues.ratio.toExponential(2)
                : hoverValues.ratio.toFixed(3)}</span>
        </div>
    {/if}
</div>

<style lang="less">
    @import '../styles/mixins.less';

    .spectrum-plot {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 100%;
        min-height: 112px;
    }

    .spectrum-plot.fill {
        flex: 1 1 auto;
    }

    .spectrum-bb {
        position: absolute;
        top: 5px;
        left: 6px;
        padding: 2px 6px;
        .ui-tooltip-surface();
        font-size: @fs-xs;
        line-height: 1.4;
        pointer-events: none;
        white-space: nowrap;
    }

    .spectrum-hover {
        position: absolute;
        right: 6px;
        bottom: 5px;
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 3px 6px;
        .ui-tooltip-surface();
        max-width: 220px;
        font-size: @fs-sm;
        line-height: 1.35;
        pointer-events: none;
        white-space: normal;

        b {
            color: #ffffff;
            font-weight: 500;
        }

        span {
            color: var(--tooltip-muted, #b8c2d0);
        }

        span.line {
            color: @accent;
        }

        span.band {
            color: @info;
        }
    }
</style>
