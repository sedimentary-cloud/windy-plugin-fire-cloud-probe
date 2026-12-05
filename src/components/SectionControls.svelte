<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import type { CrossVariable } from '../lib/crossSection';
    import type { BarbProjection } from '../render/crossSection';

    export let model = 'ecmwf';
    export let variable: CrossVariable = 'cloud';
    export let barbProjection: BarbProjection = 'projected';
    export let showClouds = false;
    export let showBarbs = true;
    export let showFireRays = true;

    const MODELS = ['ecmwf', 'icon', 'gfs'];
    const VARIABLES = [
        { id: 't', label: 'temperature °C' },
        { id: 'rh', label: 'relative humidity %' },
        { id: 'cloud', label: 'cloud cover %' },
    ] as const;

    const dispatch = createEventDispatcher<{
        modelchange: string;
        variablechange: CrossVariable;
        barbprojectionchange: BarbProjection;
        toggleclouds: boolean;
        togglebarbs: boolean;
        togglefirerays: boolean;
    }>();
</script>

<div class="controls">
    <div class="control-left">
        <select
            bind:value={model}
            on:change={() => dispatch('modelchange', model)}
            aria-label="model"
        >
            {#each MODELS as m}
                <option value={m}>{m}</option>
            {/each}
        </select>
        <select
            bind:value={variable}
            on:change={() => dispatch('variablechange', variable)}
            aria-label="element"
        >
            {#each VARIABLES as v}
                <option value={v.id}>{v.label}</option>
            {/each}
        </select>
        <select
            bind:value={barbProjection}
            on:change={() => dispatch('barbprojectionchange', barbProjection)}
            disabled={!showBarbs}
            title="wind barb projection"
            aria-label="wind barb projection"
        >
            <option value="projected">barbs: in section</option>
            <option value="direction">barbs: true direction</option>
        </select>
    </div>
    <div class="toggle-group">
        <button
            type="button"
            class="chip"
            class:on={showClouds}
            aria-pressed={showClouds}
            on:click={() => {
                showClouds = !showClouds;
                dispatch('toggleclouds', showClouds);
            }}
        >
            clouds
        </button>
        <button
            type="button"
            class="chip"
            class:on={showBarbs}
            aria-pressed={showBarbs}
            on:click={() => {
                showBarbs = !showBarbs;
                dispatch('togglebarbs', showBarbs);
            }}
        >
            wind barbs
        </button>
        <button
            type="button"
            class="chip"
            class:on={showFireRays}
            aria-pressed={showFireRays}
            on:click={() => {
                showFireRays = !showFireRays;
                dispatch('togglefirerays', showFireRays);
            }}
        >
            fire rays
        </button>
    </div>
</div>

<style lang="less">
    .controls {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        align-items: center;
        margin-bottom: 6px;

        select {
            background: #23272e;
            color: inherit;
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 4px;
            padding: 3px 5px;
            font-size: 15.8125px;
        }
    }

    .control-left {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
    }

    .toggle-group {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        align-items: center;
    }

    .chip {
        background: transparent;
        color: inherit;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 12px;
        padding: 3px 10px;
        font-size: 14.375px;
        cursor: pointer;
        opacity: 0.55;
        transition:
            opacity 0.12s ease,
            border-color 0.12s ease,
            background 0.12s ease;

        &:hover {
            opacity: 0.85;
        }

        &.on {
            opacity: 1;
            color: #ffcf87;
            border-color: #ffcf87;
            background: rgba(255, 207, 135, 0.14);
        }
    }
</style>
