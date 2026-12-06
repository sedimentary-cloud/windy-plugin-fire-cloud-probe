<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { t } from '../lib/i18n';
    import type { CrossVariable } from '../lib/crossSection';
    import type { BarbProjection } from '../render/crossSection';

    export let model = 'ecmwf';
    export let variable: CrossVariable = 'cloud';
    export let barbProjection: BarbProjection = 'projected';
    export let showClouds = false;
    export let showBarbs = true;
    export let showFireRays = false;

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
    <div class="group data-group">
        <span class="group-label">{t('数据')}</span>
        <div class="select-group">
            <label class="select-field">
                <span class="select-label">{t('模式')}</span>
                <select
                    bind:value={model}
                    on:change={() => dispatch('modelchange', model)}
                    aria-label={t('模式')}
                >
                    {#each MODELS as m}
                        <option value={m}>{m}</option>
                    {/each}
                </select>
            </label>
            <label class="select-field">
                <span class="select-label">{t('变量')}</span>
                <select
                    bind:value={variable}
                    on:change={() => dispatch('variablechange', variable)}
                    aria-label={t('变量')}
                >
                    {#each VARIABLES as v}
                        <option value={v.id}>{t(v.label)}</option>
                    {/each}
                </select>
            </label>
            <label class="select-field">
                <span class="select-label">{t('风羽')}</span>
                <select
                    bind:value={barbProjection}
                    on:change={() => dispatch('barbprojectionchange', barbProjection)}
                    disabled={!showBarbs}
                    title={t('风羽投影')}
                    aria-label={t('风羽投影')}
                >
                    <option value="projected">{t('截面内')}</option>
                    <option value="direction">{t('真实方向')}</option>
                </select>
            </label>
        </div>
    </div>

    <div class="group display-group">
        <span class="group-label">{t('显示')}</span>
        <div class="chips" role="group" aria-label={t('显示图层')}>
            <label class="chip" class:on={showClouds}>
                <input
                    type="checkbox"
                    checked={showClouds}
                    on:change={event => {
                        showClouds = event.currentTarget.checked;
                        dispatch('toggleclouds', showClouds);
                    }}
                />
                <span class="chip-box" aria-hidden="true"></span>
                <span>{t('云')}</span>
            </label>
            <label class="chip" class:on={showBarbs}>
                <input
                    type="checkbox"
                    checked={showBarbs}
                    on:change={event => {
                        showBarbs = event.currentTarget.checked;
                        dispatch('togglebarbs', showBarbs);
                    }}
                />
                <span class="chip-box" aria-hidden="true"></span>
                <span>{t('风羽')}</span>
            </label>
            <label class="chip" class:on={showFireRays}>
                <input
                    type="checkbox"
                    checked={showFireRays}
                    on:change={event => {
                        showFireRays = event.currentTarget.checked;
                        dispatch('togglefirerays', showFireRays);
                    }}
                />
                <span class="chip-box" aria-hidden="true"></span>
                <span>{t('火烧云光路')}</span>
            </label>
        </div>
    </div>
</div>

<style lang="less">
    .controls {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 20px;
        align-items: center;
        margin-bottom: 8px;
    }

    .group {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
    }

    .group-label {
        flex: 0 0 auto;
        color: rgba(230, 233, 239, 0.38);
        font-size: 12.35px;
        font-weight: 500;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .select-group {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        min-width: 0;
    }

    .select-field {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 30px;
        padding: 0 7px 0 8px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 7px;
        background: transparent;

        &:hover {
            border-color: rgba(255, 255, 255, 0.24);
        }

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.65);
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

    .display-group {
        padding-left: 20px;
        border-left: 1px solid rgba(255, 255, 255, 0.08);
    }

    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
    }

    .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 30px;
        padding: 0 9px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 7px;
        background: transparent;
        color: rgba(230, 233, 239, 0.58);
        font-size: 13px;
        cursor: pointer;
        user-select: none;
        transition:
            color 0.12s ease,
            border-color 0.12s ease,
            background 0.12s ease;

        input {
            position: absolute;
            width: 1px;
            height: 1px;
            opacity: 0;
            pointer-events: none;
        }

        &:hover {
            color: rgba(230, 233, 239, 0.85);
            border-color: rgba(255, 255, 255, 0.22);
        }

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.65);
        }

        &.on {
            color: #ffcf87;
            border-color: rgba(255, 207, 135, 0.65);
            background: transparent;
        }
    }

    .chip-box {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 12px;
        height: 12px;
        flex: 0 0 12px;
        border: 1px solid rgba(230, 233, 239, 0.35);
        border-radius: 3px;
        color: #20242b;
        font-size: 9px;
        line-height: 1;
        transition:
            background 0.12s ease,
            border-color 0.12s ease;

        .chip.on & {
            border-color: #ffcf87;
            background: #ffcf87;

            &::after {
                content: '✓';
            }
        }
    }

    @media (max-width: 680px) {
        .controls {
            grid-template-columns: 1fr;
            gap: 10px;
        }

        .display-group {
            padding-top: 10px;
            padding-left: 0;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }
    }

    @container (max-width: 560px) {
        .controls {
            grid-template-columns: 1fr;
            gap: 10px;
        }

        .display-group {
            padding-top: 10px;
            padding-left: 0;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }
    }
</style>
