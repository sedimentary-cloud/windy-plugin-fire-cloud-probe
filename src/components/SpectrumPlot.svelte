<script lang="ts">
    import { spectrumAreaPath, spectrumPolyline } from '../lib/format';

    export let spectrum: number[] = [];
    export let gradientId = 'spectrum-rainbow';
    export let cursorX: number | null = null;
    export let height = 112;
    export let fill = false;

    const VIEW_W = 280;
    const VIEW_H = 64;
    const GRID = [0, 0.25, 0.5, 0.75, 1];
    const STOPS = [
        ['0%', '#7c3aed'],
        ['13%', '#4f46e5'],
        ['27%', '#2563eb'],
        ['37%', '#06b6d4'],
        ['47%', '#22c55e'],
        ['57%', '#eab308'],
        ['67%', '#f97316'],
        ['80%', '#ef4444'],
        ['100%', '#b91c1c'],
    ];
</script>

<svg
    viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
    preserveAspectRatio="none"
    class:fill
    style={fill ? '' : `height:${height}px`}
>
    <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            {#each STOPS as [offset, color]}
                <stop {offset} stop-color={color} />
            {/each}
        </linearGradient>
    </defs>
    <path
        d={spectrumAreaPath(spectrum, VIEW_W, VIEW_H)}
        fill={`url(#${gradientId})`}
        opacity="0.28"
    />
    {#each GRID as f}
        <line
            class="grid-h"
            x1="0"
            x2={VIEW_W}
            y1={f * VIEW_H}
            y2={f * VIEW_H}
            vector-effect="non-scaling-stroke"
        />
    {/each}
    {#each GRID as f}
        <line
            class="grid-v"
            x1={f * VIEW_W}
            x2={f * VIEW_W}
            y1="0"
            y2={VIEW_H}
            vector-effect="non-scaling-stroke"
        />
    {/each}
    {#if cursorX !== null}
        <line
            class="cursor"
            x1={cursorX}
            x2={cursorX}
            y1="0"
            y2={VIEW_H}
            vector-effect="non-scaling-stroke"
        />
    {/if}
    <polyline
        class="trace"
        points={spectrumPolyline(spectrum, VIEW_W, VIEW_H)}
        vector-effect="non-scaling-stroke"
    />
</svg>

<style lang="less">
    @import '../styles/mixins.less';

    svg {
        display: block;
        width: 100%;
        height: 112px;
        box-sizing: border-box;
        overflow: hidden;
        border: 1px solid @line-divider;
        border-radius: @r-panel;
        background: rgba(0, 0, 0, 0.22);
    }

    svg.fill {
        height: 100%;
        min-height: 112px;
    }

    .grid-h {
        stroke: rgba(255, 255, 255, 0.12);
        stroke-width: 0.6;
    }

    .grid-v {
        stroke: rgba(255, 255, 255, 0.09);
        stroke-width: 0.6;
    }

    .cursor {
        stroke: rgba(255, 255, 255, 0.55);
        stroke-width: 0.8;
        stroke-dasharray: 2 2;
    }

    .trace {
        fill: none;
        stroke: @accent;
        stroke-width: 1.1;
    }
</style>
