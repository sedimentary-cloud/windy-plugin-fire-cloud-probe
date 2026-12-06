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

        <div class="legend">
            {#each series as item}
                <span><i style="background:{item.color}"></i>{item.nm} nm</span>
            {/each}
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

    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        margin-bottom: 2px;
        color: rgba(230, 233, 239, 0.42);
        font-size: 10px;
    }

    .legend span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .legend i {
        display: inline-block;
        width: 9px;
        height: 2px;
        border-radius: 1px;
    }

    svg {
        display: block;
        width: 100%;
        height: auto;
        overflow: visible;
    }

    .h-grid {
        stroke: rgba(255, 255, 255, 0.065);
        stroke-width: 0.65;
    }

    .v-grid {
        stroke: rgba(255, 255, 255, 0.045);
        stroke-width: 0.65;
    }

    .axis-labels text {
        fill: rgba(230, 233, 239, 0.44);
        font-size: 9.5px;
        paint-order: stroke;
        stroke: #1c1f24;
        stroke-width: 2.2px;
    }

    .axis-labels .unit {
        fill: rgba(230, 233, 239, 0.32);
        font-size: 9px;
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
</style>
