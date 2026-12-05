<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import {
        formatSunDate,
        formatSunDateShort,
        formatSunJump,
        formatSunJumpTime,
    } from '../lib/format';
    import type { SunEvent, SunEvents } from '../lib/sun';

    export let timeInput = '';
    export let timeMinInput = '';
    export let timeMaxInput = '';
    export let sunEvents: SunEvents | null = null;
    export let aerosolAod = 0.1;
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

<div class="time-row">
    <div class="group time-group">
        <span class="group-label">时间</span>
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
        <span class="group-label">太阳</span>
        <div class="sun-buttons">
        <button
            class="sun-btn"
            disabled={!sunEvents?.sunrise}
            title={sunEvents?.sunrise
                ? `日出 ${formatSunDate(sunEvents.sunrise.time)} ${formatSunJump(
                      sunEvents.sunrise.time,
                  )} · 太阳方位角 ${sunEvents.sunrise.azimuth.toFixed(0)}°`
                : '无日出'}
            on:click={() => dispatch('sunpick', sunEvents?.sunrise ?? null)}
        >
            <b>日出</b>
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
                ? `日落 ${formatSunDate(sunEvents.sunset.time)} ${formatSunJump(
                      sunEvents.sunset.time,
                  )} · 太阳方位角 ${sunEvents.sunset.azimuth.toFixed(0)}°`
                : '无日落'}
            on:click={() => dispatch('sunpick', sunEvents?.sunset ?? null)}
        >
            <b>日落</b>
            <span>
                {formatSunDateShort(sunEvents?.sunset?.time)}
                {formatSunJumpTime(sunEvents?.sunset?.time)}
                · {sunEvents?.sunset ? `${sunEvents.sunset.azimuth.toFixed(0)}°` : '—'}
            </span>
        </button>
            {#if sunEvents?.polar}
                <span class="tier-pill">{sunEvents.polar === 'day' ? '极昼' : '极夜'}</span>
            {/if}
        </div>
    </div>
</div>

<div class="aerosol-row">
    <span class="group-label">气溶胶</span>
    <label class="mini-field">
        <span class="mini-label">AOD<sub>550</sub></span>
        <input
            type="number"
            min="0"
            step="0.05"
            bind:value={aerosolAod}
            on:input={() => dispatch('aerosolchange', { aod: aerosolAod, scaleKm: aerosolScaleKm })}
            aria-label="550 nm 气溶胶光学厚度"
        />
    </label>
    <label class="mini-field">
        <span class="mini-label">标高 H</span>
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
            aria-label="气溶胶标高，单位 km"
        />
        <span class="mini-unit">km</span>
    </label>
    <button
        type="button"
        class="auto-h"
        class:on={autoAerosolScale}
        title={autoAerosolScale
            ? 'H 由 0–3 km 平均干稳定度自动估计；点击切换手动'
            : '手动 H；点击恢复自动估计'}
        on:click={() => dispatch('aerosolscaleautochange', !autoAerosolScale)}
    >
        自动
    </button>
</div>

{#if error && status !== 'error'}
    <p class="note error">{error}</p>
{/if}

<div class="azimuth">
    <div class="azimuth-label">
        <b>方位角 {azimuth}°</b>
        <span>0 = 北 · 90 = 东</span>
    </div>
    <input
        type="range"
        min="0"
        max="359"
        step="1"
        bind:value={azimuth}
        on:change={() => dispatch('azimuthchange', azimuth)}
        aria-label="方位角"
    />
</div>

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
        font-size: 9.5px;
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
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 7px;
        background: linear-gradient(180deg, #262b33, #20242b);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.55);
            box-shadow: 0 0 0 2px rgba(255, 207, 135, 0.1);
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
        background: rgba(255, 255, 255, 0.04);
        color: rgba(230, 233, 239, 0.55);
        font-size: 10.5px;
    }

    .sun-group {
        padding-left: 20px;
        border-left: 1px solid rgba(255, 255, 255, 0.08);
    }

    .sun-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        align-items: center;
        flex: 1 1 auto;
    }

    .sun-btn {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
        padding: 5px 9px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 7px;
        background: linear-gradient(180deg, #262b33, #20242b);
        color: #e6e9ef;
        font: inherit;
        font-size: 12px;
        cursor: pointer;
        white-space: nowrap;
        transition:
            border-color 0.12s ease,
            background 0.12s ease;

        b {
            color: #ffcf87;
            font-size: 12px;
            font-weight: 600;
            letter-spacing: 0.03em;
        }

        span {
            color: rgba(230, 233, 239, 0.55);
            font-size: 11px;
        }

        &:hover:not(:disabled) {
            border-color: rgba(255, 207, 135, 0.45);
            background: linear-gradient(180deg, #2b3039, #23272e);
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

    .aerosol-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin: 0 0 8px;
    }

    .aerosol-row .group-label {
        margin-right: 2px;
    }

    .mini-field {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 28px;
        padding: 0 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.18);

        &:focus-within {
            border-color: rgba(255, 207, 135, 0.5);
        }

        .mini-label {
            color: rgba(230, 233, 239, 0.42);
            font-size: 10px;
            white-space: nowrap;
        }

        input {
            width: 45px;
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

    .auto-h {
        height: 28px;
        padding: 0 8px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 6px;
        background: transparent;
        color: rgba(230, 233, 239, 0.5);
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        transition:
            color 0.12s ease,
            border-color 0.12s ease,
            background 0.12s ease;

        &:hover {
            color: #e6e9ef;
            background: rgba(255, 255, 255, 0.05);
        }

        &:focus-visible {
            outline: 2px solid rgba(255, 207, 135, 0.7);
            outline-offset: 1px;
        }

        &.on {
            color: #ffcf87;
            border-color: rgba(255, 207, 135, 0.5);
            background: rgba(255, 207, 135, 0.1);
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
        margin: 0 0 4px;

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
                border: 2px solid #20242b;
                border-radius: 50%;
                background: #ffcf87;
                box-shadow: 0 0 0 1px rgba(255, 207, 135, 0.55);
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
                border: 2px solid #20242b;
                border-radius: 50%;
                background: #ffcf87;
                box-shadow: 0 0 0 1px rgba(255, 207, 135, 0.55);
            }

            &:focus-visible {
                outline: 2px solid rgba(255, 207, 135, 0.7);
                outline-offset: 2px;
                border-radius: 3px;
            }
        }
    }
    @media (max-width: 680px) {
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
