<script lang="ts">
    import { createEventDispatcher, onDestroy, onMount } from 'svelte';
    import type { FireRay } from '../lib/fireCloud';
    import { tooltipFontUnits } from '../lib/chartTooltip';
    import { formatClockSeconds } from '../lib/format';
    import { t } from '../lib/i18n';
    import { buildSpectralSeries } from '../lib/spectralSeries';

    export let rays: FireRay[] = [];
    export let selectedIndex: number | null = null;
    export let fixedViewWidth: number | null = null;

    const dispatch = createEventDispatcher<{ selectindex: number }>();
    let mode: 'absolute' | 'ratio' = 'absolute';
    let svgEl: SVGSVGElement;
    let hover: { index: number; x: number } | null = null;
    let svgResizeObserver: ResizeObserver | null = null;

    const INITIAL_W = 420;
    let chartWidth = INITIAL_W;
    const VIEW_H = 146;
    const M = { top: 14, bottom: 4 };
    // The viewBox width follows the measured CSS width, so the chart keeps a
    // fixed 112px height without horizontally distorting text.
    $: viewW = fixedViewWidth && fixedViewWidth > 0
        ? fixedViewWidth
        : chartWidth > 0
          ? chartWidth
          : INITIAL_W;
    $: plotW = viewW;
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

    const BOX_W = 116;
    const BOX_H = 70;
    $: tooltipFontSize = tooltipFontUnits(viewW, chartWidth);
    // The value box is laid out in the old 9-unit metrology, then scaled with
    // the shared tooltip type size so its physical dimensions stay consistent.
    // Cap it so the box cannot outgrow this deliberately short chart.
    const MAX_BOX_SCALE = (VIEW_H - M.top - 8) / BOX_H;
    $: tooltipScale = Math.min(tooltipFontSize / 9, MAX_BOX_SCALE);
    $: effectiveTooltipFont = 9 * tooltipScale;
    $: boxW = BOX_W * tooltipScale;
    $: boxH = BOX_H * tooltipScale;
    $: hoverX = hover?.x ?? 0;
    $: hoverIndex = hover?.index ?? null;
    $: hoverRay =
        hoverIndex !== null && hoverIndex >= 0 && hoverIndex < count
            ? rays[hoverIndex]
            : null;
    $: hoverValues =
        hoverIndex !== null && hoverIndex >= 0 && hoverIndex < count
            ? series.map(item => ({
                  ...item,
                  value:
                      mode === 'absolute'
                          ? item.absolute[hoverIndex]
                          : item.ratio[hoverIndex],
              }))
            : [];
    $: tooltipX = Math.max(
        4,
        hoverX + 10 + boxW <= viewW - 4
            ? hoverX + 10
            : hoverX - boxW - 10,
    );

    const chartIndexAt = (clientX: number): { index: number; x: number } | null => {
        if (!svgEl || count === 0) return null;
        const rect = svgEl.getBoundingClientRect();
        if (rect.width <= 0) return null;
        const x = Math.max(0, Math.min(viewW, ((clientX - rect.left) / rect.width) * viewW));
        return {
            x,
            index: Math.max(0, Math.min(count - 1, Math.floor((x / viewW) * count))),
        };
    };

    const onChartPointerMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        const next = chartIndexAt(event.clientX);
        if (next) hover = next;
    };

    const onChartPointerDown = (event: PointerEvent) => {
        const next = chartIndexAt(event.clientX);
        if (next) hover = next;
    };

    const onChartPointerLeave = (event: PointerEvent) => {
        // Touch has no hover; keep the tapped readout until the next tap
        // outside the chart.
        if (event.pointerType === 'touch') return;
        hover = null;
    };

    const dismissOnOutsidePointer = (event: PointerEvent) => {
        if (!svgEl || !(event.target instanceof Node) || svgEl.contains(event.target)) return;
        hover = null;
    };

    const onChartClick = (event: MouseEvent) => {
        const next = chartIndexAt(event.clientX);
        if (!next) return;
        dispatch('selectindex', next.index);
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
        document.addEventListener('pointerdown', dismissOnOutsidePointer);
    });

    onDestroy(() => {
        svgResizeObserver?.disconnect();
        document.removeEventListener('pointerdown', dismissOnOutsidePointer);
    });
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
            viewBox={`0 0 ${viewW} ${VIEW_H}`}
            preserveAspectRatio="none"
            role="slider"
            tabindex="0"
            aria-label={t('光谱序列折线图')}
            aria-valuemin="0"
            aria-valuemax={Math.max(0, count - 1)}
            aria-valuenow={selectedIndex ?? 0}
            on:click={onChartClick}
            on:keydown={onChartKeydown}
            on:pointermove={onChartPointerMove}
            on:pointerdown={onChartPointerDown}
            on:pointerleave={onChartPointerLeave}
        >
            <g class="grid">
                {#each mode === 'absolute' ? absoluteTicks : ratioTicks as tick}
                    {@const y = yOf(tick, mode)}
                    <line class="h-grid" x1="0" x2={viewW} y1={y} y2={y} />
                {/each}
                {#each X_GRID as f}
                    <line class="v-grid" x1={f * viewW} x2={f * viewW} y1={M.top} y2={M.top + plotH} />
                {/each}
            </g>

            <g class="axis-labels">
                {#each mode === 'absolute' ? absoluteTicks : ratioTicks as tick}
                    {@const y = yOf(tick, mode)}
                    <text x="4" y={y - 2.5}>
                        {mode === 'absolute' ? formatAbsoluteTick(tick) : formatRatioTick(tick)}
                    </text>
                {/each}
                <text class="unit" x={viewW - 4} y="10" text-anchor="end">
                    {mode === 'absolute' ? 'I' : 'I / I₀'}
                </text>
            </g>

            {#if hover}
                <line
                    class="hover-line"
                    x1={hover.x}
                    x2={hover.x}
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

            {#if hoverValues.length > 0}
                <g class="value-box" style="font-size:{effectiveTooltipFont}px">
                    <rect x={tooltipX} y={M.top + 3} width={boxW} height={boxH} rx="4" />
                    <text class="value-time" x={tooltipX + 8 * tooltipScale} y={M.top + 13 * tooltipScale}>
                        {mode === 'absolute' ? 'I' : 'I / I₀'}
                        {#if hoverRay && hoverRay.time !== null}
                            · {formatClockSeconds(hoverRay.time)}
                        {:else if hoverRay}
                            · {hoverRay.elevation.toFixed(1)}°
                        {/if}
                    </text>
                    {#each hoverValues as item, index}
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
    @import '../styles/mixins.less';
    .spectral-chart {
        width: 100%;
        min-width: 0;
        margin: 2px 0 4px;
    }

    .chart-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        margin-bottom: 6px;
    }

    .chart-title {
        color: rgba(230, 233, 239, 0.62);
        font-size: @fs-xl;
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
        border: 1px solid @line-control;
        border-radius: 0;
        font: inherit;
        font-size: @fs-lg;
        cursor: pointer;

        &:first-child {
            border-radius: @r-control 0 0 @r-control;
        }

        &:last-child {
            margin-left: -1px;
            border-radius: 0 @r-control @r-control 0;
        }

        &.on {
            color: @accent;
            border-color: rgba(255, 207, 135, 0.55);
            background: @accent-wash;
        }

        .ui-focus-ring(1px);
    }

    svg {
        display: block;
        width: 100%;
        height: 146px;
        overflow: hidden;
        box-sizing: border-box;
        background: @chart-bg;
        border-radius: @r-panel;
        cursor: crosshair;
        touch-action: manipulation;
        outline: none;
    }

    svg {
        .ui-focus-ring(-2px);
    }

    svg text {
        font-family: @font-mono;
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
        fill: @text-muted;
        font-size: 8px;
        opacity: 0.8;
        paint-order: stroke;
        stroke: @chart-bg;
        stroke-width: 2.2px;
    }

    .axis-labels .unit {
        fill: @text-muted;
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

    .hover-line {
        stroke: rgba(255, 255, 255, 0.38);
        stroke-width: 0.8;
        stroke-dasharray: 3 3;
    }

    .value-box rect {
        .ui-tooltip-rect();
    }

    .value-box text {
        font-size: 1em;
        fill: var(--tooltip-text, @text);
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
        fill: var(--tooltip-text, @text);
        font-size: 1em;
        font-variant-numeric: tabular-nums;
    }
</style>
