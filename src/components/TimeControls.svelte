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
    export let tierLabel = '';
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
    <div class="time-control">
        <label>
            <span>时间</span>
            <input
                type="datetime-local"
                bind:value={timeInput}
                min={timeMinInput}
                max={timeMaxInput}
                step="3600"
                on:change={() => dispatch('timechange', timeInput)}
            />
        </label>
        <span class="dim">{tierLabel}</span>
    </div>
    <div class="sun-buttons">
        <button
            class="btn"
            disabled={!sunEvents?.sunrise}
            title={sunEvents?.sunrise
                ? `日出 ${formatSunDate(sunEvents.sunrise.time)} ${formatSunJump(
                      sunEvents.sunrise.time,
                  )} · 太阳方位角 ${sunEvents.sunrise.azimuth.toFixed(0)}°`
                : '无日出'}
            on:click={() => dispatch('sunpick', sunEvents?.sunrise ?? null)}
        >
            日出 {formatSunDateShort(sunEvents?.sunrise?.time)}
            {formatSunJumpTime(sunEvents?.sunrise?.time)} · 方位角
            {sunEvents?.sunrise ? `${sunEvents.sunrise.azimuth.toFixed(0)}°` : '—'}
        </button>
        <button
            class="btn"
            disabled={!sunEvents?.sunset}
            title={sunEvents?.sunset
                ? `日落 ${formatSunDate(sunEvents.sunset.time)} ${formatSunJump(
                      sunEvents.sunset.time,
                  )} · 太阳方位角 ${sunEvents.sunset.azimuth.toFixed(0)}°`
                : '无日落'}
            on:click={() => dispatch('sunpick', sunEvents?.sunset ?? null)}
        >
            日落 {formatSunDateShort(sunEvents?.sunset?.time)}
            {formatSunJumpTime(sunEvents?.sunset?.time)} · 方位角
            {sunEvents?.sunset ? `${sunEvents.sunset.azimuth.toFixed(0)}°` : '—'}
        </button>
        {#if sunEvents?.polar}
            <span class="dim">{sunEvents.polar === 'day' ? '极昼' : '极夜'}</span>
        {/if}
    </div>
</div>
<div class="aerosol-row">
    <span class="aerosol-label">气溶胶</span>
    <label>
        AOD<sub>550</sub>
        <input
            type="number"
            min="0"
            step="0.05"
            bind:value={aerosolAod}
            on:input={() => dispatch('aerosolchange', { aod: aerosolAod, scaleKm: aerosolScaleKm })}
            aria-label="550 nm 气溶胶光学厚度"
        />
    </label>
    <label>
        标高 H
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
        km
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
    />
</div>

<style lang="less">
    .time-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin: 6px 0 8px;
    }

    .sun-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        margin: 0;
        flex: 1 1 auto;

        .btn {
            white-space: nowrap;
        }
    }

    .btn:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }

    .btn {
        background: #2a2e35;
        color: inherit;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 4px;
        padding: 4px 8px;
        font-size: 14.375px;
        cursor: pointer;
    }

    .time-control {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin: 0;
        flex: 0 1 auto;

        label {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 14.375px;
        }

        input {
            background: #23272e;
            color: inherit;
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 4px;
            padding: 3px 5px;
            font-size: 14.375px;
            color-scheme: dark;
            max-width: 230px;
        }

        .dim {
            font-size: 12.65px;
            opacity: 0.5;
        }
    }

    .aerosol-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin: -2px 0 8px;
        font-size: 15.4px;
        opacity: 0.8;

        .aerosol-label {
            text-transform: uppercase;
            letter-spacing: 0.04em;
            opacity: 0.5;
        }

        label {
            display: inline-flex;
            align-items: baseline;
            gap: 4px;
        }

        input {
            width: 54px;
            background: #23272e;
            color: inherit;
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 3px;
            padding: 2px 4px;
            font-size: 15.4px;
            color-scheme: dark;
        }

        sub {
            font-size: 11.2px;
        }

        input:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }

        .auto-h {
            padding: 2px 6px;
            color: inherit;
            background: transparent;
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-radius: 3px;
            font: inherit;
            font-size: 12px;
            cursor: pointer;
            opacity: 0.5;
        }

        .auto-h.on {
            opacity: 1;
            border-color: rgba(255, 207, 135, 0.6);
            color: #ffcf87;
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
        margin: 6px 0 8px;

        input {
            width: 100%;
            accent-color: #ffcf87;
        }
    }

    .azimuth-label {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 12.5px;

        b {
            font-size: 15px;
        }

        span {
            opacity: 0.5;
        }
    }
</style>
