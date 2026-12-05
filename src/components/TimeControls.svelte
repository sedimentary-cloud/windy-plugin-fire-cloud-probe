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
    export let azimuth = 90;
    export let error = '';
    export let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';

    const dispatch = createEventDispatcher<{
        timechange: string;
        sunpick: SunEvent | null;
        aerosolchange: { aod: number; scaleKm: number };
        azimuthchange: number;
    }>();
</script>

<div class="time-row">
    <div class="time-control">
        <label>
            <span>time</span>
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
                ? `sunrise ${formatSunDate(sunEvents.sunrise.time)} ${formatSunJump(
                      sunEvents.sunrise.time,
                  )} · solar azimuth ${sunEvents.sunrise.azimuth.toFixed(0)}°`
                : 'sunrise unavailable'}
            on:click={() => dispatch('sunpick', sunEvents?.sunrise ?? null)}
        >
            sunrise {formatSunDateShort(sunEvents?.sunrise?.time)}
            {formatSunJumpTime(sunEvents?.sunrise?.time)} · az
            {sunEvents?.sunrise ? `${sunEvents.sunrise.azimuth.toFixed(0)}°` : '—'}
        </button>
        <button
            class="btn"
            disabled={!sunEvents?.sunset}
            title={sunEvents?.sunset
                ? `sunset ${formatSunDate(sunEvents.sunset.time)} ${formatSunJump(
                      sunEvents.sunset.time,
                  )} · solar azimuth ${sunEvents.sunset.azimuth.toFixed(0)}°`
                : 'sunset unavailable'}
            on:click={() => dispatch('sunpick', sunEvents?.sunset ?? null)}
        >
            sunset {formatSunDateShort(sunEvents?.sunset?.time)}
            {formatSunJumpTime(sunEvents?.sunset?.time)} · az
            {sunEvents?.sunset ? `${sunEvents.sunset.azimuth.toFixed(0)}°` : '—'}
        </button>
        {#if sunEvents?.polar}
            <span class="dim">polar {sunEvents.polar}</span>
        {/if}
    </div>
</div>
<div class="aerosol-row">
    <span class="aerosol-label">aerosol</span>
    <label>
        AOD<sub>550</sub>
        <input
            type="number"
            min="0"
            step="0.05"
            bind:value={aerosolAod}
            on:input={() => dispatch('aerosolchange', { aod: aerosolAod, scaleKm: aerosolScaleKm })}
            aria-label="aerosol optical depth at 550 nm"
        />
    </label>
    <label>
        H
        <input
            type="number"
            min="0.2"
            step="0.5"
            bind:value={aerosolScaleKm}
            on:input={() => dispatch('aerosolchange', { aod: aerosolAod, scaleKm: aerosolScaleKm })}
            aria-label="aerosol scale height in km"
        />
        km
    </label>
</div>
{#if error && status !== 'error'}
    <p class="note error">{error}</p>
{/if}

<div class="azimuth">
    <div class="azimuth-label">
        <b>azimuth {azimuth}°</b>
        <span>0 = N · 90 = E</span>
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
