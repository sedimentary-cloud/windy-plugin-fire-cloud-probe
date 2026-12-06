<script lang="ts">
    import type { FireRay } from '../lib/fireCloud';
    import { t } from '../lib/i18n';
    import { buildSpectralSeries } from '../lib/spectralSeries';

    export let rays: FireRay[] = [];
    export let selectedIndex: number | null = null;

    let mode: 'absolute' | 'ratio' = 'absolute';

    const VIEW_W = 420;
    const VIEW_H = 180;
    const M = { top: 20, bottom: 6 };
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

    const BOX_W = 158;
    const BOX_H = 94;
    $: selectedX =
        selectedIndex !== null && selectedIndex >= 0 && selectedIndex < count
            ? xOf(selectedIndex)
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
    $: tooltipX = Math.max(
        4,
        selectedX + 10 + BOX_W <= VIEW_W - 4
            ? selectedX + 10
            : selectedX - BOX_W - 10,
    );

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

        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={t('光谱序列折线图')}>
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

            {#if selectedValues.length > 0}
                <g class="value-box">
                    <rect x={tooltipX} y={M.top + 4} width={BOX_W} height={BOX_H} rx="4" />
                    <text class="value-head" x={tooltipX + 8} y={M.top + 18}>
                        {mode === 'absolute' ? t('绝对强度') : t('相对入射')}
                    </text>
                    {#each selectedValues as item, index}
                        <circle
                            cx={tooltipX + 11}
                            cy={M.top + 31 + index * 12}
                            r="2.5"
                            fill={item.color}
                        />
                        <text
                            class="value-nm"
                            x={tooltipX + 18}
                            y={M.top + 34 + index * 12}
                        >{item.nm} nm</text>
                        <text
                            class="value-number"
                            x={tooltipX + BOX_W - 8}
                            y={M.top + 34 + index * 12}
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
        margin: 3px 0 6px;
    }

    .chart-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 3px;
    }

    .chart-title {
        color: rgba(230, 233, 239, 0.62);
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.03em;
    }

    .mode-toggle {
        display: flex;
        gap: 4px;
    }

    .mode-toggle button {
        padding: 2px 7px;
        color: rgba(230, 233, 239, 0.48);
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 4px;
        font: inherit;
        font-size: 10.5px;
        cursor: pointer;

        &.on {
            color: #ffcf87;
            border-color: rgba(255, 207, 135, 0.55);
        }

        &:focus-visible {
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
        font-size: 10px;
        opacity: 0.8;
        paint-order: stroke;
        stroke: #1c1f24;
        stroke-width: 2.2px;
    }

    .axis-labels .unit {
        fill: #98a2b3;
        font-size: 9.5px;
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

    .value-box rect {
        fill: rgba(16, 18, 22, 0.94);
        stroke: rgba(255, 255, 255, 0.18);
        stroke-width: 0.8;
    }

    .value-box text {
        font-size: 10.5px;
        fill: #e6e9ef;
    }

    .value-box .value-head {
        fill: #b8c2d0;
        font-size: 9.5px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }

    .value-box .value-nm {
        fill: #b8c2d0;
    }

    .value-box .value-number {
        fill: #e6e9ef;
        font-variant-numeric: tabular-nums;
    }
</style>
