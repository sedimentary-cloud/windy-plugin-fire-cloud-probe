<script lang="ts">
    import { map } from '@windy/map';
    import * as windyProducts from '@windy/products';
    import { singleclick } from '@windy/singleclick';
    import store from '@windy/store';
    import * as windySubscription from '@windy/subscription';
    import * as windyUser from '@windy/user';

    import { onDestroy, onMount } from 'svelte';

    import CloudLayerPanel from './components/CloudLayerPanel.svelte';
    import CrossSectionCanvas from './components/CrossSectionCanvas.svelte';
    import SoundingPanel from './components/SoundingPanel.svelte';
    import config from './pluginConfig';
    import { cloudTableAtOrigin, type CloudTableRow } from './lib/cloudTable';
    import {
        aerosolOptionsFromUi,
        computeFireCloud,
        DEFAULT_AEROSOL,
        type FireCloudResult,
        type FireRay,
    } from './lib/fireCloud';
    import {
        buildGlowSeriesForLayer,
        pickSunEvent,
        type SunEventChoice,
    } from './lib/fireGlow';
    import {
        formatSunDate,
        formatSunDateShort,
        formatSunJump,
        formatSunJumpTime,
        toInputValue,
        toLocalLabel,
    } from './lib/format';
    import { resolveCalendar, selectCalendar, type CalendarLike } from './windy/calendar';
    import { drawMapLine, removeMapLine } from './windy/mapOverlay';
    import { fetchPointForecast } from './windy/pointForecast';
    import { SectionCache } from './windy/sectionCache';
    import { SectionLoader } from './windy/sectionLoader';
    import {
        computeSunEvents,
        roundToLocalHour,
        solarElevation,
        type SunEvent,
        type SunEvents,
    } from './lib/sun';
    import {
        CROSS_POINTS,
        destinationPoint,
        sampleGreatCircle,
        TARGET_KM,
        type CrossSection,
        type CrossVariable,
        type LatLon,
        type LinePoint,
    } from './lib/crossSection';

    const { title, name } = config;
    const MODELS = ['ecmwf', 'icon', 'gfs'];
    const VARIABLES = [
        { id: 't', label: 'temperature °C' },
        { id: 'rh', label: 'relative humidity %' },
        { id: 'cloud', label: 'cloud cover %' },
    ] as const;

    let model = 'ecmwf';
    let variable: CrossVariable = 'cloud';
    let showClouds = false;
    let showBarbs = true;
    let showFireRays = true;
    let aerosolAod = DEFAULT_AEROSOL.aod550;
    let aerosolScaleKm = DEFAULT_AEROSOL.scaleHeightM / 1000;
    let barbProjection: 'projected' | 'direction' = 'projected';
    let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
    let error = '';
    let start: LatLon | null = null;
    let end: LatLon | null = null;
    let linePoints: LinePoint[] = [];
    let section: CrossSection | null = null;
    let azimuth = 90;
    let fetchMs = 0;
    let failures = 0;
    let requestInfo = '';
    let cacheHits = 0;
    let sunEvents: SunEvents | null = null;
    let timeInput = '';
    let timeMin = 0;
    let timeMax = 0;
    let timeMinInput = '';
    let timeMaxInput = '';
    let tierLabel = '';
    let lastTargetTs = 0;
    let timelineTimer: ReturnType<typeof setTimeout> | null = null;

    const sectionCache = new SectionCache();
    const sectionLoader = new SectionLoader({
        fetchForecast: fetchPointForecast,
        cache: sectionCache,
    });

    let hoverMarker: L.CircleMarker | null = null;
    let selectedDistanceKm: number | null = null;
    let cloudTable: CloudTableRow[] = [];
    let fireCloud: FireCloudResult | null = null;
    let selectedCloudLayer: number | null = null;
    let manualFireBaseZ: number | null = null;
    let selectedGlowEvent: SunEventChoice | null = null;
    let glowSeries: FireRay[] = [];

    const asLatLon = (input: unknown): LatLon | null => {
        if (!input || typeof input !== 'object') return null;
        const outer = input as {
            lat?: number;
            lon?: number;
            lng?: number;
            latlng?: { lat?: number; lon?: number; lng?: number };
            point?: { lat?: number; lon?: number; lng?: number };
            target?: { getLatLng?: () => { lat?: number; lon?: number; lng?: number } };
        };
        const point =
            outer.latlng ??
            outer.point ??
            (typeof outer.target?.getLatLng === 'function'
                ? outer.target.getLatLng()
                : outer);
        if (!point || !Number.isFinite(point.lat)) return null;
        const lon = Number.isFinite(point.lon)
            ? (point.lon as number)
            : Number.isFinite(point.lng)
              ? (point.lng as number)
              : NaN;
        if (!Number.isFinite(lon)) return null;
        return { lat: point.lat as number, lon };
    };

    const refreshSun = () => {
        if (!start) {
            sunEvents = null;
            return;
        }
        const ts = Number(store.get('timestamp')) || Date.now();
        sunEvents = computeSunEvents(start.lat, start.lon, new Date(ts));
    };

    const syncTimeInput = () => {
        const ts = Number(store.get('timestamp'));
        if (Number.isFinite(ts)) timeInput = toInputValue(ts);
    };

    const refreshCalendar = () => {
        const table = (windyProducts ?? {}) as unknown as Record<
            string,
            { calendar?: CalendarLike }
        >;
        const currentProduct = store.get('product') as string;
        const calendar = selectCalendar(table, model, currentProduct);
        let premium = false;
        let logged = false;
        try {
            premium = windySubscription?.hasAny?.() ?? false;
            logged = windyUser?.isLoggedIn?.() ?? false;
        } catch {
            // Internal modules can be unavailable during startup; fall back.
        }

        const range = resolveCalendar({
            calendar,
            premium,
            loggedIn: logged,
            now: Date.now(),
        });
        timeMin = range.min;
        timeMax = range.max;
        timeMinInput = toInputValue(timeMin);
        timeMaxInput = toInputValue(timeMax);
        tierLabel = range.tierLabel;
        syncTimeInput();
    };

    const applyTimeInput = () => {
        const ts = new Date(timeInput).getTime();
        if (!Number.isFinite(ts)) {
            syncTimeInput();
            return;
        }
        if (ts < timeMin || ts > timeMax) {
            error = 'selected time is outside the Windy calendar range';
            syncTimeInput();
            return;
        }
        const changed = store.set('timestamp', ts);
        if (changed === false) {
            error = 'Windy rejected that timestamp';
            syncTimeInput();
            return;
        }
        error = '';
        void loadSection();
    };

    const rebuildLine = () => {
        if (!start) return;
        const points = sampleGreatCircle(start, azimuth, TARGET_KM, CROSS_POINTS);
        linePoints = points;
        end = points[points.length - 1] ?? destinationPoint(start, azimuth, TARGET_KM);
        drawMapLine(map, points);
    };

    const useSunEvent = (event: SunEvent | null) => {
        if (!event) return;
        const rounded = roundToLocalHour(event.time).getTime();
        const ts = Math.max(timeMin, Math.min(timeMax, rounded));
        if (rounded < timeMin || rounded > timeMax) {
            // Keep the jump inside the Windy calendar, even when rounding
            // pushes an event across the calendar boundary.
            error = 'sunrise/sunset was clamped to the Windy calendar boundary';
        }
        azimuth = Math.round(((event.azimuth % 360) + 360) % 360);
        rebuildLine();
        hoverMarker?.remove();
        const changed = store.set('timestamp', ts);
        if (changed === false) {
            error = 'Windy rejected the sunrise/sunset timestamp';
            return;
        }
        if (rounded >= timeMin && rounded <= timeMax) error = '';
        refreshSun();
        void loadSection();
    };

    const onSelectCloudLayer = (event: CustomEvent<number>) => {
        manualFireBaseZ = null;
        selectedCloudLayer = event.detail;
    };

    const loadSection = async () => {
        if (!start || !end) return;
        status = 'loading';
        error = '';
        failures = 0;
        fetchMs = 0;
        cacheHits = 0;
        hoverMarker?.remove();

        const targetTs = Number(store.get('timestamp')) || Date.now();
        lastTargetTs = targetTs;
        requestInfo = `${CROSS_POINTS} points · azimuth ${azimuth}°`;

        const result = await sectionLoader.load({
            start,
            end,
            linePoints,
            model,
            targetTs,
        });
        if (!result) return;

        fetchMs = result.stats.fetchMs;
        failures = result.stats.failures;
        cacheHits = result.stats.cacheHits;

        if (!result.section) {
            status = 'error';
            error = `All ${CROSS_POINTS} point requests failed or returned no sounding.`;
            return;
        }

        section = result.section;
        if (selectedDistanceKm === null) {
            selectedDistanceKm = 0;
        } else {
            selectedDistanceKm = Math.max(0, Math.min(section.totalKm, selectedDistanceKm));
        }
        status = 'ready';
    };

    const updateLine = () => {
        if (!start) return;
        refreshCalendar();
        refreshSun();
        hoverMarker?.remove();
        rebuildLine();
        void loadSection();
    };

    const setDefault = () => {
        const center = asLatLon(map.getCenter() as { lat?: number; lon?: number; lng?: number });
        if (!center) {
            status = 'error';
            error = 'map center is unavailable';
            return;
        }
        start = center;
        end = null;
        selectedDistanceKm = 0;
        manualFireBaseZ = null;
        // New origin => recompute sunrise/sunset for that point before reloading.
        refreshSun();
        updateLine();
    };

    let lastOriginClickAt = 0;
    const onMapClick = (input: unknown) => {
        const p = asLatLon(input);
        if (!p) return;
        const now = Date.now();
        // singleclick and the map click fallback can both fire for one click.
        if (now - lastOriginClickAt < 300) return;
        lastOriginClickAt = now;
        start = p;
        end = null;
        selectedDistanceKm = 0;
        manualFireBaseZ = null;
        // New origin => recompute sunrise/sunset for that point before reloading.
        refreshSun();
        updateLine();
    };
    const onMapClickFallback = (event: unknown) => onMapClick(event);

    const onSelectDistance = (event: CustomEvent<number>) => {
        selectedDistanceKm = event.detail;
    };

    const onSetFireBase = (event: CustomEvent<number>) => {
        manualFireBaseZ = event.detail;
    };

    const onCanvasHoverPosition = (event: CustomEvent<LatLon | null>) => {
        const position = event.detail;
        if (!position) {
            hoverMarker?.remove();
            hoverMarker = null;
            return;
        }
        if (!hoverMarker) {
            hoverMarker = L.circleMarker([position.lat, position.lon], {
                radius: 5,
                color: '#ffffff',
                weight: 2,
                fillColor: '#ffcf87',
                fillOpacity: 0.95,
            }).addTo(map);
        } else {
            hoverMarker.setLatLng([position.lat, position.lon]);
        }
        hoverMarker.bringToFront();
    };

    const onTimelineChange = () => {
        if (!start) return;
        const ts = Number(store.get('timestamp'));
        if (!Number.isFinite(ts)) return;
        refreshCalendar();
        refreshSun();
        if (ts === lastTargetTs) return;
        if (timelineTimer !== null) clearTimeout(timelineTimer);
        timelineTimer = setTimeout(() => {
            timelineTimer = null;
            if (!start) return;
            if (Number(store.get('timestamp')) !== lastTargetTs) {
                void loadSection();
            }
        }, 300);
    };

    $: currentSunElevation =
        start && lastTargetTs
            ? solarElevation(start.lat, start.lon, new Date(lastTargetTs))
            : NaN;
    $: aerosolOptions = aerosolOptionsFromUi(aerosolAod, aerosolScaleKm);
    $: cloudTable = section ? cloudTableAtOrigin(section) : [];
    $: fireCloud =
        section && cloudTable.length > 0
            ? computeFireCloud(
                  section,
                  cloudTable,
                  Number.isFinite(currentSunElevation) ? currentSunElevation : 0,
                  aerosolOptions,
              )
            : null;
    $: if (fireCloud && fireCloud.glows.length > 0) {
        if (
            selectedCloudLayer === null ||
            !fireCloud.glows.some(g => g.rowIndex === selectedCloudLayer)
        ) {
            selectedCloudLayer = fireCloud.glows[0].rowIndex;
        }
    }
    $: selectedGlowRow =
        cloudTable.find(row => row.index === selectedCloudLayer) ?? null;
    $: selectedGlowEvent = pickSunEvent(sunEvents, lastTargetTs);
    $: glowSeries =
        section && selectedGlowRow && selectedGlowEvent
            ? buildGlowSeriesForLayer({
                  section,
                  row: selectedGlowRow,
                  event: selectedGlowEvent,
                  manualBaseZ: manualFireBaseZ,
                  aerosol: aerosolOptions,
              })
            : [];

    onMount(() => {
        singleclick.on(name, onMapClick);
        map.on('click', onMapClickFallback);
        store.on('timestamp', onTimelineChange);
        refreshCalendar();
        setDefault();
    });

    onDestroy(() => {
        singleclick.off(name, onMapClick);
        map.off('click', onMapClickFallback);
        store.off('timestamp', onTimelineChange);
        if (timelineTimer !== null) clearTimeout(timelineTimer);
        sectionLoader.abort();
        hoverMarker?.remove();
        removeMapLine();
    });

    $: validDateLabel = Number.isFinite(section?.validTs)
        ? new Date(section!.validTs).toLocaleDateString([], {
              year: 'numeric',
              month: 'short',
              day: '2-digit',
          })
        : '';
    $: validTimeLabel = Number.isFinite(section?.validTs)
        ? new Date(section!.validTs).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
          })
        : '';
</script>

<div class="plugin__mobile-header">{title}</div>

<section class="plugin__content">
    <div class="plugin__title">
        {title}
        <div class="plugin__title__subtitle">{CROSS_POINTS}-point cross-section</div>
    </div>

    <div class="controls">
        <div class="control-left">
            <select bind:value={model} on:change={updateLine} aria-label="model">
                {#each MODELS as m}
                    <option value={m}>{m}</option>
                {/each}
            </select>
            <select bind:value={variable} aria-label="element">
                {#each VARIABLES as v}
                    <option value={v.id}>{v.label}</option>
                {/each}
            </select>
            <select
                bind:value={barbProjection}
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
                            }}
            >
                fire rays
            </button>
        </div>
    </div>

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
                    on:change={applyTimeInput}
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
                on:click={() => useSunEvent(sunEvents?.sunrise ?? null)}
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
                on:click={() => useSunEvent(sunEvents?.sunset ?? null)}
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
            on:change={updateLine}
        />
    </div>

    <p class="note small valid-line">
        {#if status === 'loading'}
            updating atomically — keeping the previous section…
        {:else if status === 'error'}
            {error}
        {:else if status === 'ready'}
            <b>{validDateLabel}</b> <b>{validTimeLabel}</b>
            <span class="dim">
                · {section?.points.length ?? 0}/{CROSS_POINTS} ok · {fetchMs} ms · cache
                {cacheHits}/{CROSS_POINTS} · {failures} failed
            </span>
        {:else}
            click the map to set the origin
        {/if}
    </p>

    <CrossSectionCanvas
        {section}
        {variable}
        {showClouds}
        {showBarbs}
        {showFireRays}
        {barbProjection}
        {azimuth}
        {selectedDistanceKm}
        {fireCloud}
        {glowSeries}
        {selectedCloudLayer}
        {status}
        hasCloudLayers={cloudTable.length > 0}
        on:selectdistance={onSelectDistance}
        on:setfirebase={onSetFireBase}
        on:hoverposition={onCanvasHoverPosition}
    />

    <p class="note small">
        {requestInfo}
        {#if section && section.minTs !== section.maxTs}
            · valid-time spread {toLocalLabel(section.minTs)} → {toLocalLabel(section.maxTs)}
        {/if}
    </p>

    <CloudLayerPanel
        {cloudTable}
        {fireCloud}
        {glowSeries}
        {selectedCloudLayer}
        {manualFireBaseZ}
        {selectedGlowEvent}
        {currentSunElevation}
        aerosol={aerosolOptions}
        on:selectlayer={onSelectCloudLayer}
    />

    <SoundingPanel
        {section}
        {selectedDistanceKm}
        {validDateLabel}
        {validTimeLabel}
    />
</section>

<style lang="less">
    .plugin__content {
        padding: 8px 10px 14px;
        font-size: 13.75px;
        color: #e6e9ef;
    }

    .plugin__title {
        font-size: 17.5px;
        font-weight: 600;
        margin-bottom: 6px;
    }

    .plugin__title__subtitle {
        font-size: 12.5px;
        font-weight: 400;
        opacity: 0.5;
        margin-top: 2px;
    }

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

    .valid-line {
        margin: 4px 0 7px;

        b {
            font-size: 14.5px;
            color: #ffffff;
            font-weight: 600;
        }

        .dim {
            font-size: 10.5px;
            opacity: 0.5;
        }
    }

    .note {
        line-height: 1.5;
        opacity: 0.8;

        &.error {
            color: #ff8a8a;
            opacity: 1;
        }

        &.small {
            font-size: 12.5px;
            opacity: 0.55;
        }
    }
</style>
