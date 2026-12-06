<script lang="ts">
    import { createEventDispatcher, onDestroy, onMount } from 'svelte';
    import type { FireRay } from '../lib/fireCloud';
    import { tooltipFontUnits } from '../lib/chartTooltip';
    import { formatClockSeconds } from '../lib/format';
    import { t } from '../lib/i18n';
    import { buildSpectralSeries } from '../lib/spectralSeries';
    import { fitBlackbodyTemperature } from '../lib/blackbodyFit';

    export let rays: FireRay[] = [];
    export let selectedIndex: number | null = null;

    const dispatch = createEventDispatcher<{ selectindex: number }>();
    let mode: 'absolute' | 'ratio' = 'absolute';
    let svgEl: SVGSVGElement;
    let svgResizeObserver: ResizeObserver | null = null;

    const VIEW_W = 420;
    let chartWidth = VIEW_W;
    const VIEW_H = 84;
    const M = { top: 14, bottom: 4 };
    const plotW = VIEW_W;
    const plotH = VIEW_H - M.top - M.bottom;
    const X_GRID = [0, 0.25, 0.5, 0.75, 1];
    const RATIO_MIN = 5e-4;
    const RATIO_LOG_MIN = Math.log10(RATIO_MIN);

    $: series = buildSpectralSeries(rays);
    $: count = rays.length;

    // The GLOW rail gives every ray one equal-width block. Place each chart
    // sample at that block's centre so the two x scales line up exactly.
    const xOf = (index: number): number =>
        count <= 1 ? plotW / 2 : ((index + 0.5) / count) * plotW;

    const niceMax = (value: number): number => {
        if (!(value > 0)) return 1;
        const base = 10 ** Math.floor(Math.log10(value));
        const scaled = value / base;
        const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
        return step * base;
    };

    $: absoluteMax = niceMax(
        Math.max(0, ...series.flatMap(item => item.absolute)),
    );

    const yOf = (value: number, view: 'absolute' | 'ratio'): number => {
        const f =
            view === 'absolute'
                ? Math.max(0, Math.min(1, value / absoluteMax))
                : (Math.log10(Math.max(RATIO_MIN, Math.min(1, value))) - RATIO_LOG_MIN) /
                  -RATIO_LOG_MIN;
        return M.top + (1 - f) * plotH;
    };

    const formatRatioTick = (value: number): string => {
        if (value >= 1) return '1';
        if (value >= 0.1) return '0.1';
        if (value >= 0.01) return '0.01';
        if (value >= 0.001) return '0.001';
        return '5e-4';
    };

    const formatAbsoluteTick = (value: number): string => {
        if (value === 0) return '0';
        if (value >= 1) return value.toFixed(1);
        if (value >= 0.1) return value.toFixed(2);
        return value.toPrecision(2);
    };

    $: absoluteTicks = [0, 0.25, 0.5, 0.75, 1].map(f => f * absoluteMax);
    $: ratioTicks = [1, 0.1, 0.01, 0.001, RATIO_MIN];

    const BOX_W = 166;
    const BB_BOX_W = 112;
    const BOX_H = 70;
    $: tooltipFontSize = tooltipFontUnits(VIEW_W, chartWidth);
    // The value box is laid out in the old 9-unit metrology, then scaled with
    // the shared tooltip type size so its physical dimensions stay consistent.
    // Cap it so the box cannot outgrow this deliberately short chart.
    const MAX_BOX_SCALE = (VIEW_H - M.top - 4) / BOX_H;
    $: tooltipScale = Math.min(tooltipFontSize / 9, MAX_BOX_SCALE);
    $: effectiveTooltipFont = 9 * tooltipScale;
    $: boxW = BOX_W * tooltipScale;
    $: boxH = BOX_H * tooltipScale;
    $: selectedX =
        selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count
            ? xOf(selectedIndex)
            : 0;
    $: selectedRay =
        selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count
            ? rays[selectedIndex]
            : null;
    $: blackbodyTemperature = selectedRay
        ? fitBlackbodyTemperature(selectedRay.spectrum)
        : 0;
    $: selectedValues =
        selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count
            ? series.map(item => ({
                  ...item,
                  value:
                      mode === 'absolute'
                          ? item.absolute[selectedIndex]
                          : item.ratio[selectedIndex],
              }))
            : [];
    $: tooltipX = (() => {
        const right = selectedX + 10;
        const left = selectedX - boxW - 10;
        const bbRight = 4 + BB_BOX_W + 7;
        if (right >= bbRight && right + boxW <= VIEW_W - 4) return right;
        if (left >= bbRight) return left;
        return bbRight;
    })();

    const onChartClick = (event: MouseEvent) => {
        if (!svgEl || count === 0) return;
        const rect = svgEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const x = ((event.clientX - rect.left) / rect.width) * VIEW_W;
        const index = Math.max(
            0,
            Math.min(count - 1, Math.floor((x / VIEW_W) * count)),
        );
        dispatch('selectindex', index);
    };

    const onChartKeydown = (event: KeyboardEvent) => {
        if (count === 0) return;
        let next = selectedIndex ?? 0;
        if (event.key === 'ArrowLeft') next = Math.max(0, next - 1);
        else if (event.key === 'ArrowRight') next = Math.min(count - 1, next + 1);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = count - 1;
        else return;
        event.preventDefault();
        dispatch('selectindex', next);
    };

    const formatValue = (value: number): string => {
        if (mode === 'absolute') {
            if (value === 0) return '0';
            if (value >= 0.1) return value.toFixed(3);
            return value.toPrecision(3);
        }
        if (value === 0) return '0';
        return value.toExponential(2);
    };

    const pathFor = (values: number[], view: 'absolute' | 'ratio'): string =>
        values
            .map((value, index) => `${index === 0 ? 'M' : 'L'}${xOf(index).toFixed(1)},${yOf(value, view).toFixed(1)}`)
            .join(' ');

    onMount(() => {
        if (!svgEl || typeof ResizeObserver === 'undefined') return;
        svgResizeObserver = new ResizeObserver(entries => {
            const width = entries[0]?.contentRect.width ?? 0;
            if (width > 0) chartWidth = width;
        });
        svgResizeObserver.observe(svgEl);
    });

    onDestroy(() => svgResizeObserver?.disconnect());
</script>

{#if count > 0}
    <div class="spectral-chart">
        <div class="chart-head">
            <div class="chart-title">{t('光谱序列')}</div>
            <div class="mode-toggle" role="group" aria-label={t('光谱纵轴')}>
                <button
                    type="button"
                    class:on={mode === 'absolute'}
                    aria-pressed={mode === 'absolute'}
                    on:click={() => (mode = 'absolute')}
                >{t('绝对强度')}</button>
                <button
                    type="button"
                    class:on={mode === 'ratio'}
                    aria-pressed={mode === 'ratio'}
                    on:click={() => (mode = 'ratio')}
                >{t('相对入射')}</button>
            </div>
        </div>

        <svg
            bind:this={svgEl}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            role="slider"
            tabindex="0"
            aria-label={t('光谱序列折线图')}
            aria-valuemin="0"
            aria-valuemax={Math.max(0, count - 1)}
            aria-valuenow={selectedIndex ?? 0}
            on:click={onChartClick}
            on:keydown={onChartKeydown}
        >
            <g class="grid">
                {#each mode === 'absolute' ? absoluteTicks : ratioTicks as tick}
                    {@const y = yOf(tick, mode)}
                    <line class="h-grid" x1="0" x2={VIEW_W} y1={y} y2={y} />
                {/each}
                {#each X_GRID as f}
                    <line class="v-grid" x1={f * VIEW_W} x2={f * VIEW_W} y1={M.top} y2={M.top + plotH} />
                {/each}
            </g>

            <g class="axis-labels">
                {#each mode === 'absolute' ? absoluteTicks : ratioTicks as tick}
                    {@const y = yOf(tick, mode)}
                    <text x="4" y={y - 2.5}>
                        {mode === 'absolute' ? formatAbsoluteTick(tick) : formatRatioTick(tick)}
                    </text>
                {/each}
                <text class="unit" x={VIEW_W - 4} y="10" text-anchor="end">
                    {mode === 'absolute' ? 'I' : 'I / I₀'}
                </text>
            </g>

            {#if selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count}
                <line
                    class="selected-line"
                    x1={xOf(selectedIndex)}
                    x2={xOf(selectedIndex)}
                    y1={M.top}
                    y2={M.top + plotH}
                />
            {/if}

            <g class="lines">
                {#each series as item}
                    <path
                        d={pathFor(mode === 'absolute' ? item.absolute : item.ratio, mode)}
                        stroke={item.color}
                    />
                {/each}
            </g>

            <g class="bb-box" pointer-events="none">
                <title>{t('黑体辐射温度')}</title>
                <rect x="4" y="2" width={BB_BOX_W} height="18" rx="4" />
                <text x="10" y="14">T_bb = {blackbodyTemperature} K</text>
            </g>

            {#if selectedValues.length > 0}
                <g class="value-box" style="font-size:{effectiveTooltipFont}px">
                    <rect x={tooltipX} y={M.top + 3} width={boxW} height={boxH} rx="4" />
                    <text class="value-time" x={tooltipX + 8 * tooltipScale} y={M.top + 13 * tooltipScale}>
                        {mode === 'absolute' ? 'I' : 'I / I₀'}
                        {#if selectedRay && selectedRay.time !== null}
                            · {formatClockSeconds(selectedRay.time)}
                        {:else if selectedRay}
                            · {selectedRay.elevation.toFixed(1)}°
                        {/if}
                    </text>
                    {#each selectedValues as item, index}
                        <circle
                            cx={tooltipX + 11 * tooltipScale}
                            cy={M.top + (22 + index * 10) * tooltipScale}
                            r={2.3 * tooltipScale}
                            fill={item.color}
                        />
                        <text
                            class="value-nm"
                            x={tooltipX + 18 * tooltipScale}
                            y={M.top + (25 + index * 10) * tooltipScale}
                        >{item.nm} nm</text>
                        <text
                            class="value-number"
                            x={tooltipX + boxW - 8 * tooltipScale}
                            y={M.top + (25 + index * 10) * tooltipScale}
                            text-anchor="end"
                        >{formatValue(item.value)}</text>
                    {/each}
                </g>
            {/if}
        </svg>
    </div>
{/if}

<style lang="less">
    .spectral-chart {
        margin: 2px 0 4px;
    }

    .chart-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-bottom: 1px;
    }

    .chart-title {
        color: rgba(230, 233, 239, 0.62);
        font-size: 14.375px;
        font-weight: 600;
        letter-spacing: 0.03em;
    }

    .mode-toggle {
        display: flex;
        gap: 0;
    }

    .mode-toggle button {
        height: 27px;
        padding: 0 10px;
        color: rgba(230, 233, 239, 0.58);
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 0;
        font: inherit;
        font-size: 13px;
        cursor: pointer;

        &:first-child {
            border-radius: 4px 0 0 4px;
        }

        &:last-child {
            margin-left: -1px;
            border-radius: 0 4px 4px 0;
        }

        &.on {
            color: #ffcf87;
            border-color: rgba(255, 207, 135, 0.55);
            background: rgba(255, 207, 135, 0.06);
        }

        &:focus-visible {
            position: relative;
            z-index: 1;
            outline: 2px solid rgba(255, 207, 135, 0.65);
            outline-offset: 1px;
        }
    }

    svg {
        display: block;
        width: 100%;
        height: auto;
        overflow: hidden;
        background: #1c1f24;
        border-radius: 6px;
        cursor: crosshair;
        touch-action: manipulation;
    }

    svg:focus-visible {
        outline: 2px solid rgba(255, 207, 135, 0.65);
        outline-offset: 1px;
    }

    svg text {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .h-grid {
        stroke: rgba(255, 255, 255, 0.09);
        stroke-width: 0.8;
    }

    .v-grid {
        stroke: rgba(255, 255, 255, 0.06);
        stroke-width: 0.8;
    }

    .axis-labels text {
        fill: #98a2b3;
        font-size: 8px;
        opacity: 0.8;
        paint-order: stroke;
        stroke: #1c1f24;
        stroke-width: 2.2px;
    }

    .axis-labels .unit {
        fill: #98a2b3;
        font-size: 7.6px;
        opacity: 0.5;
    }

    .lines path {
        fill: none;
        stroke-width: 0.95;
        stroke-linejoin: round;
        stroke-linecap: round;
        opacity: 0.92;
    }

    .selected-line {
        stroke: rgba(255, 255, 255, 0.38);
        stroke-width: 0.8;
        stroke-dasharray: 3 3;
    }

    .bb-box rect {
        fill: var(--tooltip-bg, rgba(16, 18, 22, 0.94));
        stroke: var(--tooltip-border, rgba(255, 255, 255, 0.18));
        stroke-width: 0.7;
    }

    .bb-box text {
        fill: var(--tooltip-text, #e6e9ef);
        font-size: 9px;
    }

    .value-box rect {
        fill: var(--tooltip-bg, rgba(16, 18, 22, 0.94));
        stroke: var(--tooltip-border, rgba(255, 255, 255, 0.18));
        stroke-width: 0.8;
    }

    .value-box text {
        font-size: 1em;
        fill: var(--tooltip-text, #e6e9ef);
    }

    .value-box .value-time {
        fill: var(--tooltip-muted, #b8c2d0);
        font-size: 0.95em;
    }

    .value-box .value-nm {
        fill: var(--tooltip-muted, #b8c2d0);
        font-size: 1em;
    }

    .value-box .value-number {
        fill: var(--tooltip-text, #e6e9ef);
        font-size: 1em;
        font-variant-numeric: tabular-nums;
    }
</style>
