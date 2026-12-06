<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import {
        formatSunDate,
        formatSunDateShort,
        formatSunJump,
        formatSunJumpTime,
    } from '../lib/format';
    import type { SunEvent, SunEvents } from '../lib/sun';
    import SectionPanel from './SectionPanel.svelte';
    import { t } from '../lib/i18n';

    export let timeInput = '';
    export let timeMinInput = '';
    export let timeMaxInput = '';
    export let sunEvents: SunEvents | null = null;
    export let aerosolAod = 0.1;
    export let aerosolAodAuto = true;
    export let aerosolScaleKm = 2;
    export let autoAerosolScale = true;
    export let azimuth = 90;
    export let error = '';
    export let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';

    const dispatch = createEventDispatcher<{
        timechange: string;
        sunpick: SunEvent | null;
        aerosolchange: { aod: number; scaleKm: number };
        aerosolscaleautochange: boolean;
        azimuthchange: number;
    }>();
</script>

<SectionPanel title={t('时间与太阳')} prominent>
<div class="time-row">
    <div class="group time-group">
        <span class="group-label">{t('时间')}</span>
        <label class="time-field">
            <input
                type="datetime-local"
                bind:value={timeInput}
                min={timeMinInput}
                max={timeMaxInput}
                step="3600"
                on:change={() => dispatch('timechange', timeInput)}
            />
        </label>
    </div>

    <div class="group sun-group">
        <span class="group-label">{t('太阳')}</span>
        <div class="sun-buttons">
        <button
            class="sun-btn"
            disabled={!sunEvents?.sunrise}
            title={sunEvents?.sunrise
                ? t('日出 {date} {jump} · 太阳方位角 {azimuth}°', {
                      date: formatSunDate(sunEvents.sunrise.time),
                      jump: formatSunJump(sunEvents.sunrise.time),
                      azimuth: sunEvents.sunrise.azimuth.toFixed(0),
                  })
                : t('无日出')}
            on:click={() => dispatch('sunpick', sunEvents?.sunrise ?? null)}
        >
            <b>{t('日出')}</b>
            <span>
                {formatSunDateShort(sunEvents?.sunrise?.time)}
                {formatSunJumpTime(sunEvents?.sunrise?.time)}
                · {sunEvents?.sunrise ? `${sunEvents.sunrise.azimuth.toFixed(0)}°` : '—'}
            </span>
        </button>
        <button
            class="sun-btn"
            disabled={!sunEvents?.sunset}
            title={sunEvents?.sunset
                ? t('日落 {date} {jump} · 太阳方位角 {azimuth}°', {
                      date: formatSunDate(sunEvents.sunset.time),
                      jump: formatSunJump(sunEvents.sunset.time),
                      azimuth: sunEvents.sunset.azimuth.toFixed(0),
                  })
                : t('无日落')}
            on:click={() => dispatch('sunpick', sunEvents?.sunset ?? null)}
        >
            <b>{t('日落')}</b>
            <span>
                {formatSunDateShort(sunEvents?.sunset?.time)}
                {formatSunJumpTime(sunEvents?.sunset?.time)}
                · {sunEvents?.sunset ? `${sunEvents.sunset.azimuth.toFixed(0)}°` : '—'}
            </span>
        </button>
        </div>
        {#if sunEvents?.polar}
            <span class="tier-pill">{sunEvents.polar === 'day' ? t('极昼') : t('极夜')}</span>
        {/if}
    </div>
</div>
</SectionPanel>

<div class="parameter-sections">
<SectionPanel title={t('气溶胶')} prominent>
<div class="aerosol-row">
    <div class="aerosol-group">
        <label
            class="aerosol-part"
            title={autoAerosolScale
                ? t('自动 H 开启时 AOD 锁定；关闭自动后可手动修改')
                : aerosolAodAuto
                  ? t('AOD550 默认来自 Open-Meteo（截面起点、最近小时）；手动修改后固定')
                  : t('手动 AOD550')}
        >
            <span class="mini-label">AOD<sub>550</sub></span>
            <input
                type="number"
                min="0"
                step="0.05"
                bind:value={aerosolAod}
                disabled={autoAerosolScale}
                on:input={() => dispatch('aerosolchange', { aod: aerosolAod, scaleKm: aerosolScaleKm })}
                aria-label={t('550 nm 气溶胶光学厚度')}
            />
        </label>
        <span class="part-divider" aria-hidden="true"></span>
        <label class="aerosol-part">
            <span class="mini-label">{t('标高 H')}</span>
            <input
                type="number"
                min="0.2"
                step="0.5"
                value={aerosolScaleKm}
                disabled={autoAerosolScale}
                on:input={event =>
                    dispatch('aerosolchange', {
                        aod: aerosolAod,
                        scaleKm: event.currentTarget.valueAsNumber,
                    })}
                aria-label={t('气溶胶标高，单位 km')}
            />
            <span class="mini-unit">km</span>
        </label>
        <span class="part-divider" aria-hidden="true"></span>
        <button
            type="button"
            class="auto-h"
            class:on={autoAerosolScale}
            title={autoAerosolScale
                ? t('H 由 0–3 km 平均干稳定度自动估计；点击切换手动')
                : t('手动 H；点击恢复自动估计')}
            on:click={() => dispatch('aerosolscaleautochange', !autoAerosolScale)}
        >
            {t('自动')}
        </button>
    </div>
</div>
</SectionPanel>

<SectionPanel title={t('方位角')} prominent>
<div class="azimuth">
    <div class="azimuth-label">
        <b>{azimuth}°</b>
        <span>{t('0 = 北 · 90 = 东')}</span>
    </div>
    <input
        type="range"
        min="0"
        max="359"
        step="1"
        bind:value={azimuth}
        on:change={() => dispatch('azimuthchange', azimuth)}
        aria-label={t('方位角')}
    />
</div>
</SectionPanel>
</div>

{#if error && status !== 'error'}
    <p class="note error">{error}</p>
{/if}

<style lang="less">
    .time-row {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        align-items: center;
        gap: 20px;
        margin: 2px 0 8px;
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

    .time-field {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 30px;
        padding: 0 8px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 7px;
        background: transparent;

        &:hover {
            border-color: rgba(255, 255, 255, 0.24);
        }

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.65);
        }

        input {
            width: 178px;
            max-width: 210px;
            height: 24px;
            padding: 0;
            color: #e6e9ef;
            background: transparent;
            border: 0;
            outline: 0;
            font: inherit;
            font-size: 13.5px;
            color-scheme: dark;
        }
    }

    .tier-pill {
        max-width: 190px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        padding: 4px 7px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 999px;
        background: transparent;
        color: rgba(230, 233, 239, 0.55);
        font-size: 10.5px;
    }

    .sun-group {
        flex-wrap: wrap;
        padding-left: 20px;
        border-left: 1px solid rgba(255, 255, 255, 0.08);
    }

    .sun-buttons {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        align-items: stretch;
        flex: 1 1 320px;
        min-width: 0;
        width: 100%;
    }

    .sun-btn {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
        min-width: 0;
        width: 100%;
        padding: 5px 9px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 7px;
        background: transparent;
        color: #e6e9ef;
        font: inherit;
        font-size: 12px;
        cursor: pointer;
        white-space: nowrap;
        transition:
            border-color 0.12s ease,
            background 0.12s ease;

        b {
            flex: 0 0 auto;
            color: #ffcf87;
            font-size: 12px;
            font-weight: 600;
            letter-spacing: 0.03em;
        }

        span {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            color: rgba(230, 233, 239, 0.55);
            font-size: 11px;
        }

        &:hover:not(:disabled) {
            border-color: rgba(255, 207, 135, 0.5);
            background: transparent;
        }

        &:focus-visible {
            outline: 2px solid rgba(255, 207, 135, 0.7);
            outline-offset: 1px;
        }

        &:disabled {
            opacity: 0.32;
            cursor: not-allowed;
        }
    }

    .parameter-sections {
        display: grid;
        grid-template-columns: minmax(280px, 0.8fr) minmax(0, 1.2fr);
        gap: 8px;
        align-items: stretch;
        margin-bottom: 8px;
    }

    .parameter-sections :global(.section) {
        height: 100%;
        margin-bottom: 0;
    }

    .aerosol-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }

    .aerosol-group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        width: 100%;
        min-height: 30px;
        height: auto;
        min-width: 0;
        max-width: 100%;
        overflow: visible;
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

    .aerosol-part {
        display: inline-flex;
        flex: 1 1 0;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 30px;
        min-width: 0;
        padding: 0 7px;

        &:focus-within {
            background: transparent;
        }

        .mini-label {
            flex: 0 0 auto;
            color: rgba(230, 233, 239, 0.42);
            font-size: 10px;
            white-space: nowrap;
        }

        input {
            width: 42px;
            padding: 0;
            color: #e6e9ef;
            background: transparent;
            border: 0;
            outline: 0;
            font: inherit;
            font-size: 13px;
            color-scheme: dark;
            appearance: textfield;

            &::-webkit-inner-spin-button,
            &::-webkit-outer-spin-button {
                margin: 0;
                appearance: none;
            }

            &:disabled {
                opacity: 0.45;
                cursor: not-allowed;
            }
        }

        .mini-unit {
            color: rgba(230, 233, 239, 0.4);
            font-size: 10px;
        }

        sub {
            font-size: 9px;
        }
    }

    .part-divider {
        width: 1px;
        height: 16px;
        flex: 0 0 1px;
        align-self: center;
        background: rgba(255, 255, 255, 0.1);
    }

    .auto-h {
        flex: 1 1 0;
        height: 30px;
        padding: 0 8px;
        text-align: center;
        border: 0;
        border-radius: 0;
        background: transparent;
        color: rgba(230, 233, 239, 0.5);
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        white-space: nowrap;
        transition:
            color 0.12s ease,
            background 0.12s ease;

        &:hover {
            color: #e6e9ef;
            background: transparent;
        }

        &:focus-visible {
            outline: 2px solid rgba(255, 207, 135, 0.7);
            outline-offset: -2px;
        }

        &.on {
            color: #ffcf87;
            background: transparent;
        }
    }

    .note {
        line-height: 1.5;
        opacity: 0.8;

        &.error {
            color: #ff8a8a;
            opacity: 1;
        }
    }

    .azimuth {
        display: flex;
        flex-direction: column;
        gap: 5px;
        margin: 0;

        .azimuth-label {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px;

            b {
                color: #e6e9ef;
                font-size: 12.5px;
                font-weight: 500;
            }

            span {
                color: rgba(230, 233, 239, 0.38);
                font-size: 10px;
            }
        }

        input[type='range'] {
            width: 100%;
            height: 18px;
            margin: 0;
            background: transparent;
            appearance: none;
            cursor: pointer;

            &::-webkit-slider-runnable-track {
                height: 4px;
                border-radius: 2px;
                background: linear-gradient(
                    90deg,
                    rgba(255, 207, 135, 0.5),
                    rgba(255, 255, 255, 0.14)
                );
            }

            &::-webkit-slider-thumb {
                width: 14px;
                height: 14px;
                margin-top: -5px;
                border: 0;
                border-radius: 50%;
                background: #ffcf87;
                appearance: none;
            }

            &::-moz-range-track {
                height: 4px;
                border-radius: 2px;
                background: linear-gradient(
                    90deg,
                    rgba(255, 207, 135, 0.5),
                    rgba(255, 255, 255, 0.14)
                );
            }

            &::-moz-range-thumb {
                width: 10px;
                height: 10px;
                border: 0;
                border-radius: 50%;
                background: #ffcf87;
            }

            &:focus-visible {
                outline: 2px solid rgba(255, 207, 135, 0.7);
                outline-offset: 2px;
                border-radius: 3px;
            }
        }
    }
    @media (max-width: 680px) {
        .parameter-sections {
            grid-template-columns: 1fr;
        }

        .time-row {
            grid-template-columns: 1fr;
            gap: 10px;
        }

        .sun-group {
            padding-top: 10px;
            padding-left: 0;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }
    }

    @container (max-width: 560px) {
        .parameter-sections {
            grid-template-columns: 1fr;
        }

        .time-row {
            grid-template-columns: 1fr;
            gap: 10px;
        }

        .sun-group {
            padding-top: 10px;
            padding-left: 0;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }
    }
</style>
