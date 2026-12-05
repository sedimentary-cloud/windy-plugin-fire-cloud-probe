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
        { id: 't', label: '温度 °C' },
        { id: 'rh', label: '相对湿度 %' },
        { id: 'cloud', label: '云量 %' },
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
    <div class="select-group">
        <label class="select-field">
            <span class="select-label">模式</span>
            <select
                bind:value={model}
                on:change={() => dispatch('modelchange', model)}
                aria-label="模式"
            >
                {#each MODELS as m}
                    <option value={m}>{m}</option>
                {/each}
            </select>
        </label>
        <label class="select-field">
            <span class="select-label">变量</span>
            <select
                bind:value={variable}
                on:change={() => dispatch('variablechange', variable)}
                aria-label="变量"
            >
                {#each VARIABLES as v}
                    <option value={v.id}>{v.label}</option>
                {/each}
            </select>
        </label>
        <label class="select-field">
            <span class="select-label">风羽</span>
            <select
                bind:value={barbProjection}
                on:change={() => dispatch('barbprojectionchange', barbProjection)}
                disabled={!showBarbs}
                title="风羽投影"
                aria-label="风羽投影"
            >
                <option value="projected">截面内</option>
                <option value="direction">真实方向</option>
            </select>
        </label>
    </div>

    <div class="toggle-group" role="group" aria-label="图层显示">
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
            云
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
            风羽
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
            火烧云光路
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
        margin-bottom: 8px;
    }

    .select-group {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
    }

    .select-field {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 30px;
        padding: 0 7px 0 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 7px;
        background: linear-gradient(180deg, #262b33, #20242b);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.55);
            box-shadow: 0 0 0 2px rgba(255, 207, 135, 0.1);
        }
    }

    .select-label {
        font-size: 10px;
        font-weight: 500;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: rgba(230, 233, 239, 0.42);
        white-space: nowrap;
    }

    select {
        min-width: 0;
        height: 24px;
        padding: 0 20px 0 1px;
        color: #e6e9ef;
        background-color: transparent;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23a8b0bd' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 1px center;
        background-size: 10px 6px;
        border: 0;
        outline: 0;
        font: inherit;
        font-size: 14px;
        color-scheme: dark;
        appearance: none;
        cursor: pointer;

        option {
            color: #e6e9ef;
            background: #20242b;
        }

        &:disabled {
            opacity: 0.35;
            cursor: not-allowed;
        }
    }

    .toggle-group {
        display: flex;
        flex-wrap: wrap;
        gap: 2px;
        align-items: center;
        padding: 2px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.18);
    }

    .chip {
        border: 0;
        border-radius: 6px;
        padding: 5px 9px;
        background: transparent;
        color: rgba(230, 233, 239, 0.55);
        font: inherit;
        font-size: 13.5px;
        cursor: pointer;
        transition:
            color 0.12s ease,
            background 0.12s ease,
            box-shadow 0.12s ease;

        &:hover {
            color: rgba(230, 233, 239, 0.85);
            background: rgba(255, 255, 255, 0.05);
        }

        &:focus-visible {
            outline: 2px solid rgba(255, 207, 135, 0.7);
            outline-offset: 1px;
        }

        &.on {
            color: #ffcf87;
            background: rgba(255, 207, 135, 0.14);
            box-shadow: inset 0 0 0 1px rgba(255, 207, 135, 0.24);
        }
    }
</style>
