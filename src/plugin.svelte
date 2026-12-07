<script lang="ts">
    import { map } from '@windy/map';
    import { pickerDot } from '@windy/picker';
    import { isMobile } from '@windy/rootScope';
    import bcast from '@windy/broadcast';
    import * as windyProducts from '@windy/products';
    import { singleclick } from '@windy/singleclick';
    import store from '@windy/store';
    import * as windySubscription from '@windy/subscription';
    import * as windyUser from '@windy/user';
    import { get as reverseGeocode } from '@windy/reverseName';

    import { onDestroy, onMount } from 'svelte';

    import CloudLayerPanel from './components/CloudLayerPanel.svelte';
    import CloudPhaseTable from './components/CloudPhaseTable.svelte';
    import CloudOverlapTable from './components/CloudOverlapTable.svelte';
    import CrossSectionCanvas from './components/CrossSectionCanvas.svelte';
    import ShareCardButton from './components/ShareCardButton.svelte';
    import SectionControls from './components/SectionControls.svelte';
    import SectionPanel from './components/SectionPanel.svelte';
    import TimeControls from './components/TimeControls.svelte';
    import SoundingPanel from './components/SoundingPanel.svelte';
    import ProjectDocs from './components/ProjectDocs.svelte';
    import config from './pluginConfig';
    import {
        currentLocale,
        language,
        setLanguage,
        t,
        type Language,
    } from './lib/i18n';
    import { cloudTableAtOrigin, type CloudTableRow } from './lib/cloudTable';
    import {
        DEFAULT_CLOUD_OVERLAP_POINTS,
        DEFAULT_CLOUD_PHASE_POINTS,
        resolveCloudOverlapPoints,
        resolveCloudPhasePoints,
        type CloudOverlapPoint,
        type CloudPhasePoint,
    } from './lib/cloudOverlap';
    import {
        aerosolOptionsFromUi,
        computeFireCloud,
        computeFireCloudAtBase,
        DEFAULT_AEROSOL,
        type FireCloudResult,
        type FireRay,
    } from './lib/fireCloud';
    import {
        buildGlowSeriesForBase,
    buildGlowSeriesForLayer,
        pickSunEvent,
        type SunEventChoice,
    } from './lib/fireGlow';
    import {
        formatLat,
        formatLon,
        toInputValue,
        toLocalLabel,
    } from './lib/format';
    import { aerosolScaleHeightFromSounding } from './lib/stability';
    import { buildAerosolAodUrl, parseAerosolAod } from './lib/aerosolAod';
    import { resolveCalendar, selectCalendar, type CalendarLike } from './windy/calendar';
    import { drawMapLine, removeMapLine } from './windy/mapOverlay';
    import { fetchPointForecast } from './windy/pointForecast';
    import { SectionCache } from './windy/sectionCache';
    import { SectionLoader } from './windy/sectionLoader';
    import {
        computeSunEvents,
        roundToLocalHour,
        solarAzimuth,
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

    const { title, name, author } = config;
    const titleParts = title.split(/\s*[-–—]\s*/).filter(Boolean);
    const titleMain = titleParts[0] ?? title;
    const titleSuffix = titleParts.slice(1).join(' - ');
    let model = 'ecmwf';
    let variable: CrossVariable = 'cloud';
    let showClouds = false;
    let showBarbs = true;
    let showFireRays = false;
    let mobileParamsOpen = true;
    let aerosolAod = DEFAULT_AEROSOL.aod550;
    let autoAerosolAod = true;
    let autoAerosolScale = true;
    let aerosolAodRequest = 0;
    let lastAerosolAodKey = '';
    let placeName = '';
    let placeNameRequest = 0;
    let initialTimestamp: number | null = null;
    let lastPluginTimestamp: number | null = null;
    let timestampTouched = false;
    let aerosolAodAbort: AbortController | null = null;
    let manualAerosolScaleKm = DEFAULT_AEROSOL.scaleHeightM / 1000;
    let cloudOverlapPoints: CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS.map(
        point => ({ ...point }),
    );
    let cloudPhasePoints: CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS.map(point => ({
        ...point,
    }));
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
    let lastTargetTs = 0;
    let suppressAutoAzimuthForTs: number | null = null;
    let timelineTimer: ReturnType<typeof setTimeout> | null = null;

    const sectionCache = new SectionCache();
    const sectionLoader = new SectionLoader({
        fetchForecast: fetchPointForecast,
        cache: sectionCache,
        concurrency: 3,
    });

    let hoverMarker: L.CircleMarker | null = null;
    let selectedDistanceKm: number | null = null;
    let selectionResetToken = 0;
    let cloudTable: CloudTableRow[] = [];
    let fireCloud: FireCloudResult | null = null;
    let selectedCloudLayer: number | null = null;
    let selectedGlowIndex: number | null = null;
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

    /**
     * store.set returns false for an unchanged timestamp as well as for a
     * rejected one. Treat the no-op case as accepted; only report a rejection
     * when the store did not actually land on the requested time.
     */
    const setStoreTimestamp = (ts: number): boolean => {
        const changed = store.set('timestamp', ts);
        const accepted = changed !== false || Number(store.get('timestamp')) === ts;
        if (accepted && changed !== false) {
            timestampTouched = true;
            lastPluginTimestamp = ts;
        }
        return accepted;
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
        syncTimeInput();
    };

    const applyTimeInput = () => {
        const ts = new Date(timeInput).getTime();
        if (!Number.isFinite(ts)) {
            syncTimeInput();
            return;
        }
        if (ts < timeMin || ts > timeMax) {
            error = t('所选时间超出 Windy 日历范围');
            syncTimeInput();
            return;
        }
        if (!setStoreTimestamp(ts)) {
            error = t('Windy 拒绝了该时间戳');
            syncTimeInput();
            return;
        }
        error = '';
        if (syncAzimuthToSun(ts)) rebuildLine();
        refreshSun();
        void loadSection();
    };

    const rebuildLine = () => {
        if (!start) return;
        const points = sampleGreatCircle(start, azimuth, TARGET_KM, CROSS_POINTS);
        linePoints = points;
        end = points[points.length - 1] ?? destinationPoint(start, azimuth, TARGET_KM);
        drawMapLine(map, points);
    };

    /** Point the section at the sun's azimuth for the current origin/time. */
    const syncAzimuthToSun = (ts: number): boolean => {
        if (!start || !Number.isFinite(ts)) return false;
        const az = solarAzimuth(start.lat, start.lon, new Date(ts));
        if (!Number.isFinite(az)) return false;
        const next = Math.round(((az % 360) + 360) % 360);
        if (next === azimuth) return false;
        azimuth = next;
        return true;
    };

    const useSunEvent = (event: SunEvent | null) => {
        if (!event) return;
        const rounded = roundToLocalHour(event.time).getTime();
        const ts = Math.max(timeMin, Math.min(timeMax, rounded));
        if (rounded < timeMin || rounded > timeMax) {
            // Keep the jump inside the Windy calendar, even when rounding
            // pushes an event across the calendar boundary.
            error = t('日出/日落时间被限制到 Windy 日历边界');
        }
        azimuth = Math.round(((event.azimuth % 360) + 360) % 360);
        rebuildLine();
        hoverMarker?.remove();
        suppressAutoAzimuthForTs = ts;
        if (!setStoreTimestamp(ts)) {
            suppressAutoAzimuthForTs = null;
            error = t('Windy 拒绝了日出/日落时间戳');
            return;
        }
        if (rounded >= timeMin && rounded <= timeMax) error = '';
        showFireRays = true;
        refreshSun();
        void loadSection();
    };

    const onSelectCloudLayer = (event: CustomEvent<number>) => {
        manualFireBaseZ = null;
        selectedCloudLayer = event.detail;
    };

    /**
     * Fetch a default AOD550 from Open-Meteo for the section origin and the
     * nearest UTC hour. A manual AOD edit disables this auto source.
     */
    const refreshAerosolAod = async (origin: LatLon, targetTs: number) => {
        if (!autoAerosolAod) return;
        const hour = Math.round(targetTs / 3_600_000) * 3_600_000;
        const key = `${origin.lat.toFixed(3)},${origin.lon.toFixed(3)},${hour}`;
        if (key === lastAerosolAodKey) return;
        lastAerosolAodKey = key;
        const request = ++aerosolAodRequest;
        aerosolAodAbort?.abort();
        const controller = new AbortController();
        aerosolAodAbort = controller;
        try {
            const response = await fetch(buildAerosolAodUrl(origin.lat, origin.lon, targetTs), {
                signal: controller.signal,
            });
            if (request !== aerosolAodRequest) return;
            if (!response.ok) {
                lastAerosolAodKey = '';
                return;
            }
            const value = parseAerosolAod(await response.json(), targetTs);
            if (request !== aerosolAodRequest || !autoAerosolAod) return;
            if (value !== null) aerosolAod = value;
            else lastAerosolAodKey = '';
        } catch {
            if (request !== aerosolAodRequest) return;
            // Keep the manual/default fallback when the optional source fails.
            lastAerosolAodKey = '';
        } finally {
            if (aerosolAodAbort === controller) aerosolAodAbort = null;
        }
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
        void refreshAerosolAod(start, targetTs);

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
            error = t('{n} 个采样点全部失败或没有返回探空。', { n: CROSS_POINTS });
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

    const refreshPlaceName = async (lat: number, lon: number) => {
        const request = ++placeNameRequest;
        placeName = '';
        try {
            const zoom =
                typeof map.getZoom === 'function'
                    ? Math.max(10, Math.round(map.getZoom()))
                    : 10;
            const result = await reverseGeocode({ lat, lon }, zoom);
            if (request !== placeNameRequest) return;
            const name = (result?.name ?? '').trim();
            const fallback = (result?.region ?? result?.country ?? '').trim();
            const coordinateLike = /^-?\d+(?:\.\d+)?\s*[,;]\s*-?\d+(?:\.\d+)?$/.test(name);
            placeName =
                name && (result?.nameValid !== false || fallback === '') && !coordinateLike
                    ? name
                    : fallback;
        } catch {
            if (request === placeNameRequest) placeName = '';
        }
    };

    const updateLine = () => {
        if (!start) return;
        void refreshPlaceName(start.lat, start.lon);
        refreshCalendar();
        refreshSun();
        hoverMarker?.remove();
        rebuildLine();
        void loadSection();
    };

    const storeLatLon = (key: 'detailLocation' | 'pickerLocation'): ReturnType<typeof asLatLon> => {
        const value = store.get(key) as { lat?: number; lon?: number } | null;
        return asLatLon(value);
    };

    const mobilePickerLatLon = () => {
        if (!isMobile) return null;
        try {
            return asLatLon(pickerDot?.getLatLon?.() ?? null);
        } catch {
            return null;
        }
    };

    const defaultStart = () => {
        const detail = storeLatLon('detailLocation');
        const picker = storeLatLon('pickerLocation');
        return (
            mobilePickerLatLon() ??
            (isMobile ? (detail ?? picker) : (picker ?? detail)) ??
            asLatLon(map.getCenter() as { lat?: number; lon?: number; lng?: number })
        );
    };

    const setDefault = () => {
        const center = defaultStart();
        if (!center) {
            status = 'error';
            error = t('地图中心不可用');
            return;
        }
        start = center;
        end = null;
        selectedDistanceKm = 0;
        manualFireBaseZ = null;
        showFireRays = false;
        // New origin => recompute sun position/events before reloading.
        const ts = Number(store.get('timestamp')) || Date.now();
        syncAzimuthToSun(ts);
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
        showFireRays = false;
        // New origin => recompute sun position/events before reloading.
        const ts = Number(store.get('timestamp')) || Date.now();
        syncAzimuthToSun(ts);
        refreshSun();
        updateLine();
    };
    const onMapClickFallback = (event: unknown) => onMapClick(event);

    const onSelectDistance = (event: CustomEvent<number>) => {
        selectedDistanceKm = event.detail;
        selectionResetToken++;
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
        if (ts === suppressAutoAzimuthForTs) {
            suppressAutoAzimuthForTs = null;
        } else if (syncAzimuthToSun(ts)) {
            rebuildLine();
        }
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
    $: aerosolOrigin = section?.points.find(point => point.distanceKm <= 1) ?? null;
    $: autoAerosolEstimate = aerosolOrigin
        ? aerosolScaleHeightFromSounding(aerosolOrigin.levels, aerosolOrigin.elevation)
        : null;
    $: aerosolScaleKm = autoAerosolScale
        ? (autoAerosolEstimate?.scaleHeightKm ?? DEFAULT_AEROSOL.scaleHeightM / 1000)
        : manualAerosolScaleKm;
    $: aerosolOptions = aerosolOptionsFromUi(aerosolAod, aerosolScaleKm);
    $: cloudOverlap = resolveCloudOverlapPoints(cloudOverlapPoints);
    $: cloudPhase = resolveCloudPhasePoints(cloudPhasePoints);
    $: cloudTable = section ? cloudTableAtOrigin(section, cloudOverlap, cloudPhase) : [];
    $: fireCloud =
        section && cloudTable.length > 0
            ? computeFireCloud(
                  section,
                  cloudTable,
                  Number.isFinite(currentSunElevation) ? currentSunElevation : 0,
                  aerosolOptions,
                  cloudOverlap,
                  cloudPhase,
              )
            : section && manualFireBaseZ !== null
              ? computeFireCloudAtBase(
                    section,
                    manualFireBaseZ,
                    Number.isFinite(currentSunElevation) ? currentSunElevation : 0,
                    aerosolOptions,
                    cloudOverlap,
                    cloudPhase,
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
                  overlap: cloudOverlap,
                  phase: cloudPhase,
              })
            : section && manualFireBaseZ !== null
              ? buildGlowSeriesForBase({
                    section,
                    baseZ: manualFireBaseZ,
                    aerosol: aerosolOptions,
                    overlap: cloudOverlap,
                    phase: cloudPhase,
                })
              : [];

    const closePlugin = () => bcast.emit('rqstClose', name);

    onMount(() => {
        initialTimestamp = Number(store.get('timestamp'));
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
        aerosolAodAbort?.abort();
        aerosolAodAbort = null;
        aerosolAodRequest++;
        placeNameRequest++;
        hoverMarker?.remove();
        removeMapLine();
        const currentTimestamp = Number(store.get('timestamp'));
        const pluginStillOwnsTimestamp =
            lastPluginTimestamp === null || currentTimestamp === lastPluginTimestamp;
        if (
            timestampTouched &&
            pluginStillOwnsTimestamp &&
            initialTimestamp !== null &&
            Number.isFinite(initialTimestamp)
        ) {
            store.set('timestamp', initialTimestamp);
        }
    });

    $: validDateLabel =
        $language && Number.isFinite(section?.validTs)
            ? new Date(section!.validTs).toLocaleDateString(currentLocale(), {
                  year: 'numeric',
                  month: 'short',
                  day: '2-digit',
              })
            : '';
    $: validTimeLabel =
        $language && Number.isFinite(section?.validTs)
            ? new Date(section!.validTs).toLocaleTimeString(currentLocale(), {
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : '';

    const onLanguageChange = (event: Event) => {
        const value = (event.currentTarget as HTMLSelectElement).value as Language;
        if (value === 'zh' || value === 'en') setLanguage(value);
    };
</script>

{#key $language}
<div class="plugin__mobile-header">{t(title)}</div>

<section class="plugin__content">
    <div class="plugin__topline">
        <label class="language-picker">
            <span>{t('语言')}</span>
            <select value={$language} on:change={onLanguageChange} aria-label={t('语言')}>
                <option value="zh">中文</option>
                <option value="en">English</option>
            </select>
        </label>
        <!-- Optional share-card feature: remove this button and ShareCardButton.svelte. -->
        <ShareCardButton
            {section}
            {start}
            {placeName}
            {model}
            {azimuth}
            {selectedDistanceKm}
            {validDateLabel}
            {validTimeLabel}
            ready={status === 'ready'}
            {variable}
            {showClouds}
            {showBarbs}
            {showFireRays}
            {barbProjection}
            {fireCloud}
            {glowSeries}
            {selectedCloudLayer}
            {selectedGlowEvent}
            {selectedGlowIndex}
            aerosol={aerosolOptions}
            {cloudTable}
            {status}
        />
        <button
            type="button"
            class="plugin-close"
            aria-label={t('关闭插件')}
            title={t('关闭插件')}
            on:click={closePlugin}
        >×</button>
    </div>

    <div class="plugin__title">
        <div class="plugin__title__line">
            <span>{t(titleMain)}</span>
            {#if titleSuffix}
                <span class="plugin__title__sep"> - </span>
                <span>{t(titleSuffix)}</span>
            {/if}
        </div>
        <div class="plugin__title__subtitle">{author}</div>
    </div>

    <button
        type="button"
        class="mobile-params-toggle"
        aria-expanded={mobileParamsOpen}
        on:click={() => (mobileParamsOpen = !mobileParamsOpen)}
    >
        <span>{t(mobileParamsOpen ? '收起参数' : '编辑参数')}</span>
        <span class="gizmo" aria-hidden="true">{mobileParamsOpen ? '−' : '+'}</span>
    </button>

    <div class="params-stack" class:collapsed={!mobileParamsOpen}>
    <SectionPanel title={t('数据与显示')} prominent>
        <SectionControls
            {model}
            {variable}
            {barbProjection}
            {showClouds}
            {showBarbs}
            {showFireRays}
            on:modelchange={event => {
                model = event.detail;
                updateLine();
            }}
            on:variablechange={event => (variable = event.detail)}
            on:barbprojectionchange={event => (barbProjection = event.detail)}
            on:toggleclouds={event => (showClouds = event.detail)}
            on:togglebarbs={event => (showBarbs = event.detail)}
            on:togglefirerays={event => (showFireRays = event.detail)}
        />
    </SectionPanel>

    <TimeControls
        {timeInput}
        {timeMinInput}
        {timeMaxInput}
        {sunEvents}
        {aerosolAod}
        aerosolAodAuto={autoAerosolAod}
        {aerosolScaleKm}
        {autoAerosolScale}
        {azimuth}
        {error}
        {status}
        on:timechange={event => {
            showFireRays = false;
            timeInput = event.detail;
            applyTimeInput();
        }}
        on:sunpick={event => useSunEvent(event.detail)}
        on:aerosolchange={event => {
            if (event.detail.aod !== aerosolAod) {
                autoAerosolAod = false;
                aerosolAodRequest++;
                lastAerosolAodKey = '';
            }
            aerosolAod = event.detail.aod;
            if (!autoAerosolScale) manualAerosolScaleKm = event.detail.scaleKm;
        }}
        on:aerosolscaleautochange={event => {
            if (event.detail) {
                autoAerosolScale = true;
                // Re-entering automatic mode must also restore the automatic
                // AOD source, even if the user had edited AOD earlier.
                autoAerosolAod = true;
                aerosolAodRequest++;
                lastAerosolAodKey = '';
                if (start) {
                    void refreshAerosolAod(
                        start,
                        Number(store.get('timestamp')) || Date.now(),
                    );
                }
            } else {
                manualAerosolScaleKm = aerosolScaleKm;
                autoAerosolScale = false;
                // Auto mode owns both H and AOD. Leaving it preserves the
                // current value but makes AOD manual from here on.
                autoAerosolAod = false;
                aerosolAodRequest++;
                lastAerosolAodKey = '';
            }
        }}
        on:azimuthchange={event => {
            showFireRays = false;
            azimuth = event.detail;
            updateLine();
        }}
    />

    <SectionPanel title={t('云光学参数')} prominent>
        <div class="optics-stack">
            <CloudPhaseTable
                points={cloudPhase}
                on:phasechange={event => (cloudPhasePoints = event.detail)}
            />
            <CloudOverlapTable
                points={cloudOverlap}
                divider
                on:overlapchange={event => (cloudOverlapPoints = event.detail)}
            />
        </div>
    </SectionPanel>
    </div>

    <SectionPanel title={t('大气截面')} variant="content" prominent>
        <p class="note small valid-line">
            {#if status === 'loading'}
                {t('正在原子更新 — 保留上一份截面…')}
            {:else if status === 'error'}
                {error}
            {:else if status === 'ready'}
                <b>{validDateLabel}</b> <b>{validTimeLabel}</b>
                {#if start}
                    <b>{formatLat(start.lat)} {formatLon(start.lon)}</b>
                    {#if placeName}<b class="place-name">· {placeName}</b>{/if}
                {/if}
                <span class="dim">
                    {t('· {ok}/{total} 成功 · {ms} ms · 缓存 {hits}/{total} · {failed} 失败', {
                        ok: section?.points.length ?? 0,
                        total: CROSS_POINTS,
                        ms: fetchMs,
                        hits: cacheHits,
                        failed: failures,
                    })}
                </span>
            {:else}
                {t('点击地图设置起点')}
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
    </SectionPanel>

    <CloudLayerPanel
        bind:selectedGlowIndex
        {cloudTable}
        {fireCloud}
        {glowSeries}
        {selectedCloudLayer}
        {selectedGlowEvent}
        {showFireRays}
        hasSection={section !== null}
        loading={status === 'loading'}
        aerosol={aerosolOptions}
        on:selectlayer={onSelectCloudLayer}
    />

    <SoundingPanel
        {section}
        {selectedDistanceKm}
        {validDateLabel}
        {validTimeLabel}
        resetToken={selectionResetToken}
        loading={status === 'loading'}
    />

    <ProjectDocs />
</section>
{/key}

<style lang="less">
    @import './styles/mixins.less';
    .plugin__content {
        container-type: inline-size;
        padding: 8px 10px calc(14px + env(safe-area-inset-bottom));
        font-size: @fs-xl;
        color: @text;
        overflow-x: clip;
        --tooltip-font-family: @font-mono;
        --tooltip-font-size: @fs-body;
        --tooltip-bg: rgba(16, 18, 22, 0.94);
        --tooltip-border: @line-tooltip;
        --tooltip-text: @text;
        --tooltip-muted: #b8c2d0;
        --tooltip-radius: 4px;
    }

    .mobile-params-toggle {
        display: none;
        width: 100%;
        align-items: center;
        justify-content: space-between;
        padding: 6px 9px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: @r-panel;
        background: transparent;
        color: rgba(230, 233, 239, 0.7);
        font: inherit;
        font-size: @fs-3xl;
        font-weight: 600;
        cursor: pointer;
    }

    .mobile-params-toggle .gizmo {
        color: @accent;
        font-size: @fs-2xl;
    }

    @container (max-width: @bp-narrow) {
        .mobile-params-toggle {
            display: flex;
            margin-bottom: 8px;
        }

        .params-stack.collapsed {
            display: none;
        }
    }

    .plugin__topline {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
        margin-bottom: 2px;
    }

    .language-picker {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: rgba(230, 233, 239, 0.48);
        font-size: @fs-xl;
    }

    .language-picker select {
        height: 29px;
        padding: 0 7px;
        color: rgba(230, 233, 239, 0.72);
        background: transparent;
        border: 1px solid @line-control;
        border-radius: @r-sm;
        font: inherit;
        font-size: @fs-xl;
        color-scheme: dark;
        cursor: pointer;
    }

    .language-picker select:focus-visible {
        outline: 2px solid @accent-line;
        outline-offset: 1px;
    }

    .plugin-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 29px;
        height: 29px;
        padding: 0;
        border: 1px solid @line-control;
        border-radius: @r-sm;
        background: transparent;
        color: rgba(230, 233, 239, 0.5);
        font: inherit;
        font-size: @fs-4xl;
        line-height: 1;
        cursor: pointer;

        &:hover {
            color: @text;
            border-color: @line-control-hover;
        }

        .ui-focus-ring(1px);
    }

    .plugin__title {
        font-size: @fs-display;
        font-weight: 600;
        line-height: 1.18;
        margin-bottom: 6px;
        text-align: center;
    }

    .plugin__title__line {
        display: flex;
        align-items: baseline;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0 6px;
    }

    .plugin__title__sep {
        white-space: nowrap;
    }

    .plugin__title__subtitle {
        font-size: @fs-2xl;
        font-weight: 400;
        opacity: 0.5;
        margin-top: 5px;
        text-align: center;
    }

    @container (max-width: @bp-narrow) {
        .plugin__title {
            text-align: center;
        }

        .plugin__title__line {
            flex-direction: column;
            align-items: center;
            gap: 0;
        }

        .plugin__title__sep {
            display: none;
        }

        .plugin__title__subtitle {
            text-align: center;
        }
    }

    .valid-line {
        margin: 4px 0 7px;

        b {
            font-size: @fs-xl;
            color: #ffffff;
            font-weight: 600;
        }

        .dim {
            font-size: @fs-xs;
            opacity: 0.5;
        }

        .place-name {
            color: @accent;
        }
    }

    .note {
        line-height: 1.5;
        opacity: 0.8;

        &.small {
            font-size: @fs-body;
            opacity: 0.55;
        }
    }
</style>
