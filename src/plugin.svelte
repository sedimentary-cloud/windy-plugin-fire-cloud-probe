<script lang="ts">
    import { getPointForecastData } from '@windy/fetch';
    import { map } from '@windy/map';
    import * as windyProducts from '@windy/products';
    import { singleclick } from '@windy/singleclick';
    import store from '@windy/store';
    import * as windySubscription from '@windy/subscription';
    import * as windyUser from '@windy/user';

    import { onDestroy, onMount, tick } from 'svelte';

    import HabitIcon from './components/HabitIcon.svelte';
    import Hodograph from './components/Hodograph.svelte';
    import SkewT from './components/SkewT.svelte';
    import config from './pluginConfig';
    import { buildBarb } from './lib/barbs';
    import { detectCloudBands } from './lib/cloudBands';
    import { cloudTableAtOrigin, type CloudTableRow } from './lib/cloudTable';
    import {
        computeFireCloud,
        computeGlowSeries,
        maxVertexElevationDeg,
        rayVertexKm,
        rgbToHex,
        type FireCloudResult,
        type FireRay,
    } from './lib/fireCloud';
    import { buildFirePalette } from './lib/firePalette';
    import { VIEW_ANGLES_DEG, viewHeightM } from './lib/viewGeometry';
    import { profileFromCrossPoint } from './lib/profileFromPoint';
    import { stabilityOverlayColor } from './lib/stability';
    import {
        buildCustomParcel,
        bunkersMotion,
        computeParcels,
        deriveMetrics,
        heightAtPressure,
        toSpeedDir,
        type Wind,
    } from './lib/thermo';
    import {
        computeSunEvents,
        roundToLocalHour,
        solarElevation,
        type SunEvent,
        type SunEvents,
    } from './lib/sun';
    import {
        buildCrossSection,
        cloudColor,
        CROSS_POINTS,
        destinationPoint,
        elevationAtDistance,
        fieldValueAt,
        humidityColor,
        levelsFromSounding,
        nearestIndex,
        positionAtDistance,
        sampleGreatCircle,
        temperatureColor,
        windAt,
        TARGET_KM,
        type CrossPoint,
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
    let aerosolAod = 0.1;
    let aerosolScaleKm = 2;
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

    interface CacheEntry {
        payload: any;
        minTs: number;
        maxTs: number;
    }

    const forecastCache = new Map<string, CacheEntry>();
    const CACHE_LIMIT = 60;

    const cacheKey = (point: LinePoint): string =>
        `${model}|${point.lat.toFixed(5)}|${point.lon.toFixed(5)}`;

    const cachedPayload = (point: LinePoint, targetTs: number): any | null => {
        const key = cacheKey(point);
        const entry = forecastCache.get(key);
        if (!entry) return null;
        const times: number[] = entry.payload?.data?.ts ?? [];
        if (times.length === 0) return null;
        const step = times.length > 1 ? Math.abs(times[1] - times[0]) : 3_600_000;
        if (targetTs < times[0] - step / 2 || targetTs > times[times.length - 1] + step / 2) {
            return null;
        }
        // LRU touch.
        forecastCache.delete(key);
        forecastCache.set(key, entry);
        cacheHits++;
        return entry.payload;
    };

    const storeCachedPayload = (point: LinePoint, payload: any) => {
        const times: number[] = payload?.data?.ts ?? [];
        if (times.length === 0) return;
        const key = cacheKey(point);
        forecastCache.delete(key);
        forecastCache.set(key, {
            payload,
            minTs: times[0],
            maxTs: times[times.length - 1],
        });
        while (forecastCache.size > CACHE_LIMIT) {
            const oldest = forecastCache.keys().next().value;
            if (oldest === undefined) break;
            forecastCache.delete(oldest);
        }
    };

    const PLOT_MARGIN = { left: 52, right: 64, top: 24, bottom: 34 };

    interface HoverInfo {
        x: number;
        y: number;
        lat: number;
        lon: number;
        distanceKm: number;
        z: number;
        ground: number;
    }

    let canvas: HTMLCanvasElement | undefined;
    let lineLayer: L.Polyline | null = null;
    let originMarker: L.CircleMarker | null = null;
    let pointLayers: L.Layer[] = [];
    let hoverMarker: L.CircleMarker | null = null;
    let hover: HoverInfo | null = null;
    let hoverValues: {
        t: number | null;
        rh: number | null;
        cloud: number | null;
        wind: number | null;
        windDir: number | null;
    } = {
        t: null,
        rh: null,
        cloud: null,
        wind: null,
        windDir: null,
    };
    let hoverLeft = 4;
    let hoverTop = 4;
    let hoverInfoEl: HTMLDivElement | undefined;
    let selectedDistanceKm: number | null = null;
    let cloudTable: CloudTableRow[] = [];
    let fireCloud: FireCloudResult | null = null;
    let selectedCloudLayer: number | null = null;
    let manualFireBaseZ: number | null = null;
    let selectedGlowEvent: { type: 'sunrise' | 'sunset'; event: SunEvent } | null = null;
    let glowSeries: FireRay[] = [];
    let selectedGlowIndex: number | null = null;
    let selectedPaletteIndex: number | null = null;
    let hoveredPaletteIndex: number | null = null;
    let copiedPaletteHex = '';
    let copyResetTimer: ReturnType<typeof setTimeout> | null = null;
    let selectedIndex: number | null = null;
    let showSb = true;
    let showMu = true;
    let showMl = true;
    let customPick: { p: number; t: number } | null = null;
    let manualMotion: Wind | null = null;
    let abortController: AbortController | null = null;
    let seq = 0;

    const toLocalLabel = (ts: number): string =>
        Number.isFinite(ts)
            ? new Date(ts).toLocaleString(undefined, {
                  month: 'short',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : '–';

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

    const formatLat = (lat: number): string =>
        `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'}`;
    const formatLon = (lon: number): string =>
        `${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;

    const formatValue = (value: number | null, digits: number, unit: string): string =>
        value === null ? '–' : `${value.toFixed(digits)} ${unit}`;

    const nearestPointIndex = (points: CrossPoint[], distanceKm: number): number | null => {
        if (points.length === 0) return null;
        let best = 0;
        let diff = Number.POSITIVE_INFINITY;
        for (let i = 0; i < points.length; i++) {
            const d = Math.abs(points[i].distanceKm - distanceKm);
            if (d < diff) {
                diff = d;
                best = i;
            }
        }
        return best;
    };

    const fmt = (value: number | undefined | null, digits = 0): string =>
        value !== undefined && value !== null && Number.isFinite(value)
            ? value.toFixed(digits)
            : '–';

    const formatWind = (speed: number | null, direction: number | null): string =>
        speed === null || direction === null
            ? '–'
            : `${speed.toFixed(1)} m/s · ${Math.round(direction)}°`;

    const positionHover = () => {
        if (!canvas || !hover || !hoverInfoEl) return;
        const wrap = canvas.parentElement;
        if (!wrap) return;
        const rect = wrap.getBoundingClientRect();
        const w = hoverInfoEl.offsetWidth;
        const h = hoverInfoEl.offsetHeight;
        let left = hover.x + 12;
        if (left + w > rect.width - 4) left = hover.x - w - 12;
        let top = hover.y - 8;
        if (top + h > rect.height - 4) top = hover.y - h - 8;
        hoverLeft = Math.max(4, Math.min(left, rect.width - w - 4));
        hoverTop = Math.max(4, Math.min(top, rect.height - h - 4));
    };

    const formatSunTime = (date: Date | null | undefined): string =>
        date
            ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '—';

    const refreshSun = () => {
        if (!start) {
            sunEvents = null;
            return;
        }
        const ts = Number(store.get('timestamp')) || Date.now();
        sunEvents = computeSunEvents(start.lat, start.lon, new Date(ts));
    };

    const formatSunJump = (date: Date | null | undefined): string => {
        if (!date) return '—';
        const rounded = roundToLocalHour(date);
        const actual = formatSunTime(date);
        const target = formatSunTime(rounded);
        return actual === target ? actual : `${actual} → ${target}`;
    };

    const formatSunDate = (date: Date | null | undefined): string =>
        date
            ? date.toLocaleDateString([], { month: 'short', day: '2-digit' })
            : '—';

    const formatSunDateShort = (date: Date | null | undefined): string => {
        if (!date) return '—';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
    };

    const formatSunJumpTime = (date: Date | null | undefined): string =>
        date ? formatSunTime(roundToLocalHour(date)) : '—';

    const formatFullTime = (time: number | null): string =>
        time
            ? new Date(time).toLocaleString([], {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
              })
            : '—';

    const spectrumPolyline = (spectrum: number[], width = 280, height = 64): string => {
        const max = Math.max(...spectrum, 1e-9);
        return spectrum
            .map(
                (value, i) =>
                    `${((i / Math.max(1, spectrum.length - 1)) * width).toFixed(1)},${(
                        height -
                        (Math.max(0, value) / max) * height
                    ).toFixed(1)}`,
            )
            .join(' ');
    };

    const copyPaletteColor = (hex: string, index: number) => {
        selectedPaletteIndex = index;
        const done = () => {
            copiedPaletteHex = hex;
            if (copyResetTimer !== null) clearTimeout(copyResetTimer);
            copyResetTimer = setTimeout(() => {
                copiedPaletteHex = '';
                copyResetTimer = null;
            }, 1600);
        };
        const fallback = () => {
            const area = document.createElement('textarea');
            area.value = hex;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            try {
                document.execCommand('copy');
                done();
            } finally {
                area.remove();
            }
        };
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(hex).then(done).catch(fallback);
        } else {
            fallback();
        }
    };

    const toInputValue = (ts: number): string => {
        const d = new Date(ts);
        if (!Number.isFinite(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
            d.getHours(),
        )}:${pad(d.getMinutes())}`;
    };

    const syncTimeInput = () => {
        const ts = Number(store.get('timestamp'));
        if (Number.isFinite(ts)) timeInput = toInputValue(ts);
    };

    interface CalendarLike {
        start?: number;
        end?: number;
        premiumStart?: number | null;
    }

    const refreshCalendar = () => {
        const table = (windyProducts ?? {}) as unknown as Record<
            string,
            { calendar?: CalendarLike }
        >;
        const currentProduct = store.get('product') as string;
        const calendar = table[model]?.calendar ?? table[currentProduct]?.calendar;
        const now = Date.now();
        const day = 86_400_000;
        const start = Number(calendar?.start);
        const end = Number(calendar?.end);
        const premiumStart = Number(calendar?.premiumStart);
        let premium = false;
        let logged = false;
        try {
            premium = windySubscription?.hasAny?.() ?? false;
            logged = windyUser?.isLoggedIn?.() ?? false;
        } catch {
            // Internal modules can be unavailable during startup; fall back.
        }

        timeMin = Number.isFinite(start) ? start : now;
        timeMax = Number.isFinite(end) ? end : now + 10 * day;
        if (!premium && Number.isFinite(premiumStart) && premiumStart > 0) {
            timeMax = Math.min(timeMax, premiumStart);
        }
        if (timeMax < timeMin) timeMax = timeMin;
        timeMinInput = toInputValue(timeMin);
        timeMaxInput = toInputValue(timeMax);
        tierLabel = premium
            ? 'premium'
            : logged
              ? 'free account'
              : 'guest';
        if (!calendar) tierLabel += ' · calendar fallback';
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
        drawMapLine(points);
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
        hideHover();
        const changed = store.set('timestamp', ts);
        if (changed === false) {
            error = 'Windy rejected the sunrise/sunset timestamp';
            return;
        }
        if (rounded >= timeMin && rounded <= timeMax) error = '';
        refreshSun();
        void loadSection();
    };

    const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
        new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('request timeout')), ms);
            promise.then(
                value => {
                    clearTimeout(timer);
                    resolve(value);
                },
                err => {
                    clearTimeout(timer);
                    reject(err);
                },
            );
        });

    const pickPayload = (response: unknown): any | null => {
        const r = response as Record<string, any> | null;
        const candidates = [r, r?.data, r?.data?.data, r?.data?.data?.data];
        return (
            candidates.find(c => c && typeof c === 'object' && c.sounding) ??
            candidates.find(c => c && typeof c === 'object' && c.header) ??
            r?.data ??
            r
        );
    };

    const drawMapLine = (points: LinePoint[]) => {
        lineLayer?.remove();
        originMarker?.remove();
        for (const layer of pointLayers) {
            layer.remove();
        }
        pointLayers = [];

        const coords: Array<[number, number]> = points.map(p => [p.lat, p.lon]);
        lineLayer = L.polyline(coords, {
            color: '#ffcf87',
            weight: 2,
            opacity: 0.9,
            dashArray: '5 4',
        }).addTo(map);

        if (points[0]) {
            originMarker = L.circleMarker([points[0].lat, points[0].lon], {
                radius: 5,
                color: '#ffffff',
                weight: 2,
                fillColor: '#ffcf87',
                fillOpacity: 1,
            }).addTo(map);
        }

        for (const point of points) {
            const marker = L.circleMarker([point.lat, point.lon], {
                radius: 2.2,
                color: '#ffcf87',
                weight: 1,
                fillColor: '#ffcf87',
                fillOpacity: 0.65,
            }).addTo(map);
            pointLayers.push(marker);
        }
    };

    const removeMapLine = () => {
        lineLayer?.remove();
        lineLayer = null;
        originMarker?.remove();
        originMarker = null;
        for (const layer of pointLayers) {
            layer.remove();
        }
        pointLayers = [];
    };

    const makePoint = async (
        point: LinePoint,
        targetTs: number,
        days: number,
        controller: AbortController,
    ): Promise<CrossPoint | null> => {
        let payload = cachedPayload(point, targetTs);
        if (payload) {
            console.log(`[cross] cache hit ${point.lat.toFixed(4)},${point.lon.toFixed(4)}`);
        } else {
            const response = await withTimeout(
                getPointForecastData(
                    model as never,
                    {
                        lat: point.lat,
                        lon: point.lon,
                        step: 1,
                        days,
                        interpolate: true,
                    },
                    { header: true, sounding: true },
                    { abortSignal: controller.signal },
                ),
                20_000,
            );
            payload = pickPayload(response);
            if (!payload?.sounding) return null;
            storeCachedPayload(point, payload);
        }
        const times: number[] = payload.data?.ts ?? [];
        const idx = nearestIndex(times, targetTs);
        if (idx < 0) return null;
        const elevation =
            Number.isFinite(payload.header?.elevation) && payload.header.elevation > -500
                ? payload.header.elevation
                : 0;
        const levels = levelsFromSounding(payload.sounding, idx);
        if (levels.length === 0) return null;
        return {
            ...point,
            elevation,
            validTs: times[idx],
            levels,
            cloudBands: detectCloudBands(levels),
        };
    };

    const loadSection = async () => {
        if (!start || !end) return;
        const run = ++seq;
        abortController?.abort();
        const controller = new AbortController();
        abortController = controller;
        status = 'loading';
        error = '';
        failures = 0;
        fetchMs = 0;
        cacheHits = 0;
        hideHover();

        const targetTs = Number(store.get('timestamp')) || Date.now();
        lastTargetTs = targetTs;
        const days = Math.max(2, Math.ceil((targetTs - Date.now()) / 86_400_000) + 1);
        requestInfo = `${CROSS_POINTS} points · azimuth ${azimuth}°`;

        const started = performance.now();
        const results: Array<CrossPoint | null> = new Array(linePoints.length).fill(null);
        let cursor = 0;
        let failed = 0;

        const worker = async () => {
            while (cursor < linePoints.length) {
                const index = cursor++;
                if (run !== seq) return;
                const point = linePoints[index];
                const pointStart = performance.now();
                try {
                    results[index] = await makePoint(point, targetTs, days, controller);
                } catch {
                    results[index] = null;
                }
                const pointMs = Math.round(performance.now() - pointStart);
                if (results[index] === null) {
                    failed++;
                    console.warn(`[cross] point ${index + 1}/${linePoints.length} failed in ${pointMs} ms`, point);
                } else {
                    console.log(
                        `[cross] point ${index + 1}/${linePoints.length} ${pointMs} ms, ` +
                            `${results[index]?.levels.length ?? 0} levels`,
                        point,
                    );
                }
            }
        };

        const workers = Array.from(
            { length: Math.min(5, linePoints.length) },
            () => worker(),
        );
        await Promise.all(workers);
        if (run !== seq) return;
        fetchMs = Math.round(performance.now() - started);
        failures = failed;

        const ok = results.filter((p): p is CrossPoint => p !== null);
        if (ok.length === 0) {
            status = 'error';
            error = 'All 21 point requests failed or returned no sounding.';
            return;
        }

        section = buildCrossSection(start, end, ok, failures);
        if (selectedDistanceKm === null) {
            selectedDistanceKm = 0;
        } else {
            selectedDistanceKm = Math.max(0, Math.min(section.totalKm, selectedDistanceKm));
        }
        customPick = null;
        manualMotion = null;
        status = 'ready';
        await tick();
        drawCanvas();
    };

    const updateLine = () => {
        if (!start) return;
        refreshCalendar();
        refreshSun();
        hideHover();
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

    const hideHover = () => {
        hover = null;
        hoverMarker?.remove();
        hoverMarker = null;
    };

    const onCanvasMove = (event: MouseEvent) => {
        if (!canvas || !section || status !== 'ready') return;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const plotW = rect.width - PLOT_MARGIN.left - PLOT_MARGIN.right;
        const plotH = rect.height - PLOT_MARGIN.top - PLOT_MARGIN.bottom;
        if (
            x < PLOT_MARGIN.left ||
            x > PLOT_MARGIN.left + plotW ||
            y < PLOT_MARGIN.top ||
            y > PLOT_MARGIN.top + plotH
        ) {
            hideHover();
            return;
        }

        const f = (x - PLOT_MARGIN.left) / plotW;
        const distanceKm = f * section.totalKm;
        const z = (1 - (y - PLOT_MARGIN.top) / plotH) * section.maxHeightM;
        const position = positionAtDistance(section.points, distanceKm);
        if (!position) return;
        const ground = elevationAtDistance(section.points, distanceKm) ?? 0;
        hover = {
            x,
            y,
            lat: position.lat,
            lon: position.lon,
            distanceKm,
            z: Math.max(0, Math.min(section.maxHeightM, z)),
            ground,
        };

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
        void tick().then(positionHover);
    };

    const onCanvasClick = (event: MouseEvent) => {
        if (!canvas || !section || status !== 'ready') return;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const plotW = rect.width - PLOT_MARGIN.left - PLOT_MARGIN.right;
        const plotH = rect.height - PLOT_MARGIN.top - PLOT_MARGIN.bottom;
        if (
            x < PLOT_MARGIN.left ||
            x > PLOT_MARGIN.left + plotW ||
            y < PLOT_MARGIN.top ||
            y > PLOT_MARGIN.top + plotH
        ) {
            return;
        }
        const z = Math.max(
            0,
            Math.min(
                section.maxHeightM,
                (1 - (y - PLOT_MARGIN.top) / plotH) * section.maxHeightM,
            ),
        );
        if (showFireRays && cloudTable.length > 0) {
            // Fire-ray picking: keep x=0 and use only the clicked height.
            const ground = section.points[0]?.elevation ?? 0;
            manualFireBaseZ = Math.max(ground, z);
            return;
        }
        const f = (x - PLOT_MARGIN.left) / plotW;
        selectedDistanceKm = Math.max(0, Math.min(section.totalKm, f * section.totalKm));
        customPick = null;
        manualMotion = null;
        drawCanvas();
    };

    const drawCanvas = () => {
        if (!canvas || !section) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const margin = PLOT_MARGIN;
        const plotW = Math.max(1, rect.width - margin.left - margin.right);
        const plotH = Math.max(1, rect.height - margin.top - margin.bottom);
        const maxHeight = section.maxHeightM;
        const totalKm = section.totalKm;
        const yOf = (heightM: number) =>
            margin.top + plotH - (Math.max(0, Math.min(maxHeight, heightM)) / maxHeight) * plotH;
        const xOf = (km: number) =>
            margin.left + (totalKm > 0 ? km / totalKm : 0) * plotW;

        ctx.fillStyle = '#1c2027';
        ctx.fillRect(0, 0, rect.width, rect.height);

        const field = variable === 't' ? section.t : variable === 'rh' ? section.rh : section.cloud;
        const color =
            variable === 't'
                ? temperatureColor
                : variable === 'rh'
                  ? humidityColor
                  : cloudColor;

        // Draw the raster with shared, rounded pixel boundaries and clipping.
        // Without this, fractional cell edges are antialiased and look like
        // thin boundary lines between adjacent rectangles.
        ctx.save();
        ctx.beginPath();
        ctx.rect(margin.left, margin.top, plotW, plotH);
        ctx.clip();
        for (let j = 0; j < section.heights.length - 1; j++) {
            const y0 = yOf(section.heights[j]);
            const y1 = yOf(section.heights[j + 1]);
            const ya = Math.round(Math.min(y0, y1));
            const yb = Math.round(Math.max(y0, y1));
            for (let i = 0; i < section.points.length - 1; i++) {
                const vals = [
                    field[j]?.[i],
                    field[j]?.[i + 1],
                    field[j + 1]?.[i],
                    field[j + 1]?.[i + 1],
                ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
                if (vals.length < 2) continue;
                const avg = vals.reduce((sum, v) => sum + v, 0) / vals.length;
                const xa = Math.round(xOf(section.points[i].distanceKm));
                const xb = Math.round(xOf(section.points[i + 1].distanceKm));
                ctx.fillStyle = color(avg);
                ctx.fillRect(xa, ya, Math.max(1, xb - xa), Math.max(1, yb - ya));

                // For cloud cover, overlay the per-cell stability margin.
                // Stable cells are transparent; neutral/unstable cells turn orange.
                if (variable === 'cloud') {
                    const stab = [
                        section.stability[j]?.[i],
                        section.stability[j]?.[i + 1],
                        section.stability[j + 1]?.[i],
                        section.stability[j + 1]?.[i + 1],
                    ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
                    if (stab.length > 0) {
                        const stabAvg = stab.reduce((sum, v) => sum + v, 0) / stab.length;
                        ctx.fillStyle = stabilityOverlayColor(stabAvg, avg);
                        ctx.fillRect(xa, ya, Math.max(1, xb - xa), Math.max(1, yb - ya));
                    }
                }
            }
        }
        ctx.restore();

        // z-order: field -> cloud polygons -> terrain mask -> axes.
        // Cloud polygons are below terrain, so the gray terrain layer hides
        // any part of a band that falls below ground. They are off by default.
        if (showClouds) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(margin.left, margin.top, plotW, plotH);
            ctx.clip();
            ctx.strokeStyle = 'rgba(235,245,255,0.45)';
            ctx.lineWidth = 0.8;
            for (let i = 0; i < section.points.length; i++) {
                const point = section.points[i];
                const bands = point.cloudBands ?? [];
                if (bands.length === 0) continue;
                const prev = section.points[i - 1];
                const next = section.points[i + 1];
                const x0 =
                    i === 0
                        ? 0
                        : (prev.distanceKm + point.distanceKm) / 2;
                const x1 =
                    i === section.points.length - 1
                        ? totalKm
                        : (point.distanceKm + next.distanceKm) / 2;
                const xa = xOf(x0);
                const xb = xOf(x1);
                for (const band of bands) {
                    const yLow = yOf(band.lowZ);
                    const yHigh = yOf(band.highZ);
                    ctx.beginPath();
                    ctx.moveTo(xa, yLow);
                    ctx.lineTo(xb, yLow);
                    ctx.lineTo(xb, yHigh);
                    ctx.lineTo(xa, yHigh);
                    ctx.closePath();
                    ctx.fillStyle = 'rgba(225,240,255,0.22)';
                    ctx.fill();
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        // Wind barbs: sparse every 2 km vertically and every 2nd point horizontally.
        // They are below terrain so a barb that falls underground is hidden.
        if (showBarbs) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(margin.left, margin.top, plotW, plotH);
            ctx.clip();
            for (let h = 2000; h <= maxHeight; h += 2000) {
                const j = section.heights.indexOf(h);
                if (j < 0) continue;
                for (let i = 0; i < section.points.length; i += 2) {
                    const speed = section.wind[j]?.[i];
                    const dir = section.windDir[j]?.[i];
                    if (speed === null || speed === undefined || !Number.isFinite(speed)) continue;
                    if (dir === null || dir === undefined || !Number.isFinite(dir)) continue;
                    let barbSpeed = speed;
                    let barbDir = dir;
                    if (barbProjection === 'projected') {
                        const angle = ((dir - azimuth) * Math.PI) / 180;
                        const along = -speed * Math.cos(angle);
                        barbSpeed = Math.abs(along);
                        barbDir = along >= 0 ? 270 : 90;
                    }
                    const x = xOf(section.points[i].distanceKm);
                    const y = yOf(h);
                    const geom = buildBarb(x, y, barbDir, barbSpeed);
                    if (geom.calm) {
                        ctx.beginPath();
                        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
                        ctx.fillStyle = 'rgba(255,255,255,0.8)';
                        ctx.fill();
                    } else {
                        const path = new Path2D(geom.d);
                        ctx.strokeStyle = 'rgba(15,20,28,0.85)';
                        ctx.lineWidth = 2.4;
                        ctx.stroke(path);
                        ctx.fillStyle = 'rgba(255,255,255,0.92)';
                        ctx.fill(path);
                        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
                        ctx.lineWidth = 0.9;
                        ctx.stroke(path);
                    }
                }
            }
            ctx.restore();
        }

        // Terrain mask, drawn on top of the field and cloud polygons.
        const drawTerrainMask = () => {
            const current = section;
            if (!current || current.points.length <= 1) return;
            ctx.beginPath();
            current.points.forEach((point, i) => {
                const x = xOf(point.distanceKm);
                const y = yOf(point.elevation);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            const lastX = xOf(current.points[current.points.length - 1].distanceKm);
            const firstX = xOf(current.points[0].distanceKm);
            const bottom = yOf(0);
            ctx.lineTo(lastX, bottom);
            ctx.lineTo(firstX, bottom);
            ctx.closePath();
            ctx.fillStyle = 'rgba(105,108,115,0.95)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(190,180,160,0.9)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        };
        drawTerrainMask();

        // Height grid and labels.
        ctx.fillStyle = 'rgba(220,225,235,0.75)';
        ctx.font = '12.5px system-ui';
        ctx.textAlign = 'right';
        for (let h = 0; h <= maxHeight; h += 2000) {
            const y = yOf(h);
            ctx.fillText(`${h / 1000}`, margin.left - 6, y + 3);
            ctx.strokeStyle = 'rgba(255,255,255,0.08)';
            ctx.beginPath();
            ctx.moveTo(margin.left, y);
            ctx.lineTo(margin.left + plotW, y);
            ctx.stroke();
        }
        ctx.save();
        ctx.translate(12, margin.top + plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText('geometric height km MSL', 0, 0);
        ctx.restore();

        ctx.textAlign = 'center';
        for (let i = 0; i <= 4; i++) {
            const x = margin.left + (i / 4) * plotW;
            ctx.fillText(`${((totalKm * i) / 4).toFixed(0)} km`, x, margin.top + plotH + 18);
        }

        // Variable color bar.
        const spec =
            variable === 't'
                ? { min: -60, max: 30, title: 'T °C', labels: [30, 0, -60] }
                : variable === 'rh'
                  ? { min: 0, max: 105, title: 'RH %', labels: [105, 80, 40, 0] }
                  : { min: 0, max: 100, title: 'cloud %', labels: [100, 50, 0] };
        const barX = margin.left + plotW + 18;
        const barW = 10;
        for (let i = 0; i < 100; i++) {
            const value = spec.max - ((spec.max - spec.min) * i) / 99;
            ctx.fillStyle = color(value);
            ctx.fillRect(barX, margin.top + (i / 100) * plotH, barW, plotH / 100 + 1);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(220,225,235,0.75)';
        for (const label of spec.labels) {
            const y = margin.top + ((spec.max - label) / (spec.max - spec.min)) * plotH;
            ctx.fillText(`${label}`, barX + barW + 4, y + 3);
        }
        ctx.fillText(spec.title, barX - 2, margin.top - 10);
        ctx.fillText('terrain', margin.left, margin.top - 10);

        // Default viewing-angle helper lines from the 0 km ground point.
        if (section.points.length > 0) {
            const originZ = section.points[0].elevation;
            if (originZ <= maxHeight) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(margin.left, margin.top, plotW, plotH);
                ctx.clip();
                // Keep the guides below the fire rays in the z-order.
                ctx.strokeStyle = 'rgba(115,120,130,0.72)';
                ctx.lineWidth = 0.55;
                ctx.setLineDash([3, 2]);
                for (const angle of VIEW_ANGLES_DEG) {
                    ctx.beginPath();
                    let started = false;
                    for (let x = 0; x <= totalKm; x += 2) {
                        const z = viewHeightM(originZ, angle, x);
                        if (!Number.isFinite(z) || z > maxHeight) break;
                        if (!started) {
                            ctx.moveTo(xOf(0), yOf(z));
                            started = true;
                        } else {
                            ctx.lineTo(xOf(x), yOf(z));
                        }
                    }
                    if (started) ctx.stroke();
                }
                ctx.setLineDash([]);
                ctx.restore();
            }
        }

        if (showFireRays && fireCloud) {
            const glow =
                fireCloud.glows.find(g => g.rowIndex === selectedCloudLayer) ??
                fireCloud.glows[0];
            if (glow) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(margin.left, margin.top, plotW, plotH);
                ctx.clip();
                const rays = glowSeries.length > 0 ? glowSeries : glow.rays;
                for (let i = 0; i < rays.length; i++) {
                    const ray = rays[i];
                    const latest = i === rays.length - 1;
                    ctx.globalAlpha = latest ? 0.95 : 0.45;
                    ctx.strokeStyle = ray.css;
                    ctx.lineWidth = latest ? 1.6 : 1;
                    ctx.beginPath();
                    ray.points.forEach((point, j) => {
                        const x = xOf(point.x);
                        const y = yOf(point.z);
                        if (j === 0) ctx.moveTo(x, y);
                        else ctx.lineTo(x, y);
                    });
                    ctx.stroke();
                }
                ctx.globalAlpha = 1;
                // The selected parabola family starts exactly at this cloud base.
                ctx.beginPath();
                ctx.arc(xOf(0) + 4, yOf(glow.baseZ), 5, 0, Math.PI * 2);
                ctx.fillStyle = glow.css;
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.restore();
            }
        }

        // Rays must pass behind terrain: re-apply the terrain mask above them.
        if (showFireRays && fireCloud) {
            drawTerrainMask();
        }

        if (selectedDistanceKm !== null) {
            const x = xOf(selectedDistanceKm);
            ctx.save();
            ctx.setLineDash([6, 4]);
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x, margin.top);
            ctx.lineTo(x, margin.top + plotH);
            ctx.stroke();
            ctx.restore();
        }
    };

    let resizeObserver: ResizeObserver | null = null;

    const onTimelineChange = () => {
        if (!start) return;
        const ts = Number(store.get('timestamp'));
        if (!Number.isFinite(ts)) return;
        refreshCalendar();
        refreshSun();
        if (ts === lastTargetTs) return;
        if (timelineTimer !== null) clearTimeout(timelineTimer);
        if (copyResetTimer !== null) clearTimeout(copyResetTimer);
        timelineTimer = setTimeout(() => {
            timelineTimer = null;
            if (!start) return;
            if (Number(store.get('timestamp')) !== lastTargetTs) {
                void loadSection();
            }
        }, 300);
    };

    $: hoverValues = (() => {
        if (!hover || !section) {
            return { t: null, rh: null, cloud: null, wind: null, windDir: null };
        }
        const wind = windAt(section, hover.distanceKm, hover.z);
        return {
            t: fieldValueAt(section, 't', hover.distanceKm, hover.z),
            rh: fieldValueAt(section, 'rh', hover.distanceKm, hover.z),
            cloud: fieldValueAt(section, 'cloud', hover.distanceKm, hover.z),
            wind: wind.speed,
            windDir: wind.direction,
        };
    })();

    $: selectedIndex =
        section && selectedDistanceKm !== null
            ? nearestPointIndex(section.points, selectedDistanceKm)
            : null;
    $: selectedProfile =
        section && selectedIndex !== null
            ? profileFromCrossPoint(section.points[selectedIndex])
            : null;
    $: selectedParcels =
        selectedProfile && selectedProfile.levels.length >= 3
            ? computeParcels(selectedProfile.levels)
            : [];
    $: selectedLclP = selectedParcels[0]?.lcl;
    $: selectedLclZ =
        selectedProfile && Number.isFinite(selectedLclP)
            ? heightAtPressure(selectedProfile.levels, selectedLclP as number)
            : NaN;
    $: customParcel =
        selectedProfile && customPick
            ? buildCustomParcel(selectedProfile.levels, customPick.p, customPick.t)
            : null;
    $: parcelVisibility = { SB: showSb, MU: showMu, ML: showMl };
    $: selectedBunkers =
        selectedProfile && selectedProfile.levels.length > 1
            ? bunkersMotion(selectedProfile.levels)
            : null;
    $: selectedMotion = manualMotion ?? selectedBunkers?.rm ?? { u: 0, v: 0 };
    $: selectedDerived =
        selectedProfile && selectedProfile.levels.length >= 3
            ? deriveMetrics(selectedProfile.levels, selectedMotion)
            : null;
    $: selectedMotionDir = toSpeedDir(selectedMotion.u, selectedMotion.v);
    $: currentSunElevation =
        start && lastTargetTs
            ? solarElevation(start.lat, start.lon, new Date(lastTargetTs))
            : NaN;
    $: cloudTable = section ? cloudTableAtOrigin(section) : [];
    $: fireCloud =
        section && cloudTable.length > 0
            ? computeFireCloud(
                  section,
                  cloudTable,
                  Number.isFinite(currentSunElevation) ? currentSunElevation : 0,
                  {
                      aod550: Math.max(0, Number.isFinite(aerosolAod) ? aerosolAod : 0.1),
                      scaleHeightM:
                          Math.max(0.2, Number.isFinite(aerosolScaleKm) ? aerosolScaleKm : 2) *
                          1000,
                  },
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
    $: selectedGlowEvent = (() => {
        if (!sunEvents) return null;
        const options: Array<{ type: 'sunrise' | 'sunset'; event: SunEvent }> = [];
        if (sunEvents.sunrise) options.push({ type: 'sunrise', event: sunEvents.sunrise });
        if (sunEvents.sunset) options.push({ type: 'sunset', event: sunEvents.sunset });
        if (options.length === 0) return null;
        const target = lastTargetTs || Date.now();
        let best = options[options.length - 1];
        let bestDiff = Number.POSITIVE_INFINITY;
        for (const option of options) {
            const diff = Math.abs(option.event.time.getTime() - target);
            if (
                diff < bestDiff ||
                (diff === bestDiff && option.type === 'sunset')
            ) {
                bestDiff = diff;
                best = option;
            }
        }
        return best;
    })();
    $: glowSeries = (() => {
        if (!section || !selectedGlowRow || !selectedGlowEvent) return [];
        const origin = section.points.find(p => p.distanceKm <= 1);
        if (!origin) return [];
        const eventMs = selectedGlowEvent.event.time.getTime();
        const baseZ =
            manualFireBaseZ ?? selectedGlowRow.baseZ + origin.elevation;
        const curveCount = 50;
        // Limit the family to vertex positions between x=0 and the horizon
        // sqrt(2Rh). maxVertexElevationDeg is negative for below-horizon sun.
        const firstElevation = -0.1;
        const lastElevation = Math.min(firstElevation, maxVertexElevationDeg(baseZ));
        const targets = Array.from({ length: curveCount }, (_, i) =>
            firstElevation +
            ((lastElevation - firstElevation) * i) / (curveCount - 1),
        );
        // Sunrise/sunset event times use the apparent horizon (~-0.8°), so a
        // target like -0.1° can be on either side of the event. Search both
        // sides and let the elevation interpolation pick the closest time.
        const samples = Array.from({ length: 361 }, (_, i) => {
            const t = eventMs + (i - 180) * 60_000;
            return {
                t,
                e: solarElevation(origin.lat, origin.lon, new Date(t)),
            };
        }).sort((a, b) => a.e - b.e);
        const timeAtElevation = (target: number): number => {
            if (target <= samples[0].e) return samples[0].t;
            const last = samples[samples.length - 1];
            if (target >= last.e) return last.t;
            for (let i = 0; i < samples.length - 1; i++) {
                const a = samples[i];
                const b = samples[i + 1];
                if (target >= a.e && target <= b.e) {
                    const span = b.e - a.e;
                    const f = span > 1e-9 ? (target - a.e) / span : 0;
                    return a.t + f * (b.t - a.t);
                }
            }
            return eventMs;
        };
        const times = targets.map(timeAtElevation);
        const series = computeGlowSeries(
            section,
            baseZ,
            [...new Set(times)].sort((a, b) => a - b),
            {
                aod550: Math.max(0, Number.isFinite(aerosolAod) ? aerosolAod : 0.1),
                scaleHeightM:
                    Math.max(0.2, Number.isFinite(aerosolScaleKm) ? aerosolScaleKm : 2) *
                    1000,
            },
        );
        // Keep the time axis and swatch order chronological.
        return series;
    })();
    $: if (selectedGlowIndex !== null && selectedGlowIndex >= glowSeries.length) {
        selectedGlowIndex = null;
    }
    $: selectedGlowRay =
        selectedGlowIndex !== null ? (glowSeries[selectedGlowIndex] ?? null) : null;
    $: selectedPalette = selectedGlowRay
        ? buildFirePalette(
              // Directly use the cloud-base spectrum of the clicked GLOW block.
              selectedGlowRay.spectrum,
              selectedGlowRay.elevation,
              {
                  aod550: Math.max(0, Number.isFinite(aerosolAod) ? aerosolAod : 0.1),
                  scaleHeightM:
                      Math.max(0.2, Number.isFinite(aerosolScaleKm) ? aerosolScaleKm : 2) *
                      1000,
              },
          )
        : null;

    $: if (!selectedPalette) selectedPaletteIndex = null;
    $: selectedPaletteCell =
        selectedPalette && selectedPaletteIndex !== null
            ? (selectedPalette.cells[selectedPaletteIndex] ?? null)
            : null;
    $: hoveredPaletteCell =
        selectedPalette && hoveredPaletteIndex !== null
            ? (selectedPalette.cells[hoveredPaletteIndex] ?? null)
            : null;

    onMount(() => {
        singleclick.on(name, onMapClick);
        map.on('click', onMapClickFallback);
        store.on('timestamp', onTimelineChange);
        refreshCalendar();
        if (canvas) {
            resizeObserver = new ResizeObserver(() => drawCanvas());
            resizeObserver.observe(canvas);
        }
        setDefault();
    });

    onDestroy(() => {
        singleclick.off(name, onMapClick);
        map.off('click', onMapClickFallback);
        store.off('timestamp', onTimelineChange);
        if (timelineTimer !== null) clearTimeout(timelineTimer);
        if (copyResetTimer !== null) clearTimeout(copyResetTimer);
        resizeObserver?.disconnect();
        abortController?.abort();
        hideHover();
        removeMapLine();
    });

    $: if (section && canvas) {
        void fireCloud;
        void glowSeries;
        drawCanvas();
    }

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
        <div class="plugin__title__subtitle">21-point cross-section</div>
    </div>

    <div class="controls">
        <div class="control-left">
            <select bind:value={model} on:change={updateLine} aria-label="model">
                {#each MODELS as m}
                    <option value={m}>{m}</option>
                {/each}
            </select>
            <select bind:value={variable} on:change={drawCanvas} aria-label="element">
                {#each VARIABLES as v}
                    <option value={v.id}>{v.label}</option>
                {/each}
            </select>
            <select
                bind:value={barbProjection}
                disabled={!showBarbs}
                on:change={drawCanvas}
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
                    drawCanvas();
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
                    drawCanvas();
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
                    drawCanvas();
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

    <div class="canvas-wrap">
        <canvas
            bind:this={canvas}
            on:mousemove={onCanvasMove}
            on:mouseleave={hideHover}
            on:click={onCanvasClick}
        ></canvas>
        {#if hover}
            <div class="hover-line" style="left:{hover.x}px"></div>
            <div
                class="hover-info"
                bind:this={hoverInfoEl}
                style="left:{hoverLeft}px; top:{hoverTop}px"
            >
                <div><span>lat</span><b>{formatLat(hover.lat)}</b></div>
                <div><span>lon</span><b>{formatLon(hover.lon)}</b></div>
                <div><span>distance</span><b>{hover.distanceKm.toFixed(0)} km</b></div>
                <div><span>height</span><b>{hover.z.toFixed(0)} m MSL</b></div>
                <div><span>ground</span><b>{hover.ground.toFixed(0)} m</b></div>
                <div class="hover-values">
                    <div><span>T</span><b>{formatValue(hoverValues.t, 1, '°C')}</b></div>
                    <div><span>RH</span><b>{formatValue(hoverValues.rh, 0, '%')}</b></div>
                    <div><span>cloud</span><b>{formatValue(hoverValues.cloud, 0, '%')}</b></div>
                    <div>
                        <span>wind (raw)</span>
                        <b>{formatWind(hoverValues.wind, hoverValues.windDir)}</b>
                    </div>
                </div>
                {#if hover.z < hover.ground}
                    <div class="below">below ground</div>
                {/if}
            </div>
        {/if}
        {#if status === 'loading'}
            <div class="overlay">loading…</div>
        {/if}
    </div>

    <p class="note small">
        {requestInfo}
        {#if section && section.minTs !== section.maxTs}
            · valid-time spread {toLocalLabel(section.minTs)} → {toLocalLabel(section.maxTs)}
        {/if}
    </p>

    {#if cloudTable.length > 0}
        <div class="fire-table">
            <div class="fire-table-head">
                <b>Cloud layers at 0 km · fire-cloud base light</b>
                <span>
                    {manualFireBaseZ !== null
                        ? `custom base ${(manualFireBaseZ / 1000).toFixed(2)} km`
                        : 'select a layer to trace'}
                </span>
                <span>
                    {selectedGlowEvent
                        ? `${selectedGlowEvent.type} ${formatSunTime(selectedGlowEvent.event.time)}`
                        : 'no sunrise/sunset'}
                </span>
                <span>
                    sun elevation
                    {Number.isFinite(currentSunElevation)
                        ? `${currentSunElevation.toFixed(1)}°`
                        : '—'}
                </span>
            </div>
            <div class="cloud-cards">
                {#each cloudTable as row}
                    {@const glow = fireCloud?.glows.find(g => g.rowIndex === row.index)}
                    {@const visibleHabits = row.habitTypes.filter(
                        habit => habit.broad !== 'uncertain',
                    )}
                    <article class="cloud-card" class:selected={selectedCloudLayer === row.index}>
                        <div class="cloud-card-top">
                            <button
                                type="button"
                                class="layer-pick"
                                class:on={selectedCloudLayer === row.index}
                                aria-pressed={selectedCloudLayer === row.index}
                                on:click={() => {
                                    manualFireBaseZ = null;
                                    selectedCloudLayer = row.index;
                                    drawCanvas();
                                }}
                            >
                                {selectedCloudLayer === row.index ? 'selected' : 'trace'}
                            </button>
                            <div class="card-type">
                                <b>{row.genus}</b>
                                <span>{row.confidence.toFixed(0)}% confidence</span>
                            </div>
                            <div class="card-cloud">
                                <b>{row.maxCloud.toFixed(0)}%</b>
                                <span>cloud</span>
                            </div>
                            <span
                                class="glow-swatch"
                                style="background:{glow?.css ?? '#222'}"
                                title={glow?.primary.blocked ? 'ray blocked by terrain' : 'cloud-base light'}
                            ></span>
                        </div>

                        <div class="card-facts">
                            <div class="card-fact">
                                <span>base–top</span>
                                <b>
                                    {(row.baseZ / 1000).toFixed(2)}–
                                    {(row.topZ / 1000).toFixed(2)} km AGL
                                </b>
                            </div>
                            <div class="card-fact">
                                <span>thickness</span>
                                <b>{row.thickness.toFixed(0)} m</b>
                            </div>
                            <div class="card-fact">
                                <span>unstable</span>
                                <b>
                                    {row.unstableFraction === null
                                        ? '–'
                                        : `${(row.unstableFraction * 100).toFixed(0)}%`}
                                </b>
                            </div>
                        </div>

                        {#if visibleHabits.length > 0}
                            <div class="habit-stack">
                                <div class="habit-stack-title">all detected major ice habits</div>
                                <div class="habit-grid">
                                    {#each visibleHabits as habit}
                                        <div
                                            class="habit-tile"
                                            title={`${habit.broad} · ${habit.lowZ.toFixed(0)}–${habit.highZ.toFixed(0)} m AGL · detected over ${(habit.thickness / Math.max(1, row.thickness) * 100).toFixed(0)}% of layer`}
                                        >
                                            <HabitIcon broad={habit.broad} />
                                            <div class="habit-copy">
                                                <b>
                                                    {habit.broad}
                                                    {#if habit.mixedPhase}
                                                        <span class="mixed">(Mixed Phase)</span>
                                                    {/if}
                                                </b>
                                                <span>
                                                    {(habit.lowZ / 1000).toFixed(2)}–
                                                    {(habit.highZ / 1000).toFixed(2)} km
                                                </span>
                                                <span>
                                                    {(habit.thickness / Math.max(1, row.thickness) * 100).toFixed(0)}%
                                                </span>
                                            </div>
                                        </div>
                                    {/each}
                                </div>
                            </div>
                        {/if}
                    </article>
                {/each}
            </div>

            {#if glowSeries.length > 0}
                <div class="glow-series">
                    <div class="glow-series-head">
                        <span>GLOW time series · {selectedGlowEvent?.type ?? '—'}</span>
                        <span>
                            {formatSunTime(new Date(glowSeries[0].time ?? 0))} →
                            {formatSunTime(new Date(glowSeries[glowSeries.length - 1].time ?? 0))}
                        </span>
                    </div>
                    <div class="glow-rail">
                        {#each glowSeries as ray, i}
                            <button
                                type="button"
                                class="glow-block"
                                class:selected={selectedGlowIndex === i}
                                style="background:{ray.css}"
                                aria-label={`glow at ${formatFullTime(ray.time)}`}
                                title={`${formatSunTime(new Date(ray.time ?? 0))} · sun@0km ${ray.elevation.toFixed(1)}° · vertex ${rayVertexKm(ray.elevation).toFixed(0)} km · τa ${ray.tauAerosol.toFixed(2)}`}
                                on:click={() => (selectedGlowIndex = i)}
                            ></button>
                        {/each}
                    </div>
                    <div class="glow-axis">
                        {#each [0, 1, 2, 3, 4] as tick}
                            <span>
                                {formatSunTime(
                                    new Date(
                                        glowSeries[
                                            Math.round((tick * (glowSeries.length - 1)) / 4)
                                        ].time ?? 0,
                                    ),
                                )}
                            </span>
                        {/each}
                    </div>

                    {#if selectedGlowRay && selectedPalette}
                        {@const selectedHex = rgbToHex(selectedGlowRay.rgb)}
                        <div class="glow-detail">
                            <div class="glow-detail-head">
                                <span
                                    class="detail-swatch"
                                    style="background:{selectedGlowRay.css}"
                                ></span>
                                <b>{formatFullTime(selectedGlowRay.time)}</b>
                                <span class="hex">#{selectedHex}</span>
                                <span>sun@0km {selectedGlowRay.elevation.toFixed(1)}°</span>
                                <span>vertex {rayVertexKm(selectedGlowRay.elevation).toFixed(0)} km</span>
                                <span>τc {selectedGlowRay.tauCloud.toFixed(2)}</span>
                                <span>τa {selectedGlowRay.tauAerosol.toFixed(2)}</span>
                                {#if selectedGlowRay.blocked}
                                    <span class="blocked">blocked</span>
                                {/if}
                            </div>

                            <div class="glow-detail-grid">
                                <div class="spectrum-box">
                                    <div class="detail-title">cloud-base spectrum</div>
                                    <svg viewBox="0 0 280 64" preserveAspectRatio="none">
                                        {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                            <line
                                                x1="0"
                                                x2="280"
                                                y1={f * 64}
                                                y2={f * 64}
                                                stroke="rgba(255,255,255,0.12)"
                                                stroke-width="0.6"
                                            />
                                        {/each}
                                        {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                            <line
                                                x1={f * 280}
                                                x2={f * 280}
                                                y1="0"
                                                y2="64"
                                                stroke="rgba(255,255,255,0.09)"
                                                stroke-width="0.6"
                                            />
                                        {/each}
                                        <polyline
                                            points={spectrumPolyline(selectedGlowRay.spectrum)}
                                            fill="none"
                                            stroke="#ffcf87"
                                            stroke-width="1.3"
                                        />
                                    </svg>
                                    <div class="spectrum-axis">
                                        <span>400 nm</span><span>550</span><span>700</span>
                                    </div>
                                </div>

                                <div class="palette-box">
                                    <div class="detail-title">
                                        火烧云调色盘 · sun ↔ sky
                                        · sky {(selectedPalette.skyLevel * 100).toFixed(0)}%
                                    </div>
                                    <div
                                        class="palette-grid"
                                        style={`grid-template-columns:repeat(${selectedPalette.columns},1fr)`}
                                    >
                                        {#each selectedPalette.cells as cell, index}
                                            <button
                                                type="button"
                                                class="palette-cell"
                                                class:selected={selectedPaletteIndex === index}
                                                style="background:{cell.css}"
                                                aria-label={`palette cell ${cell.hex}`}
                                                title={`sun ${((1 - cell.skyMix) * 100).toFixed(0)}% / sky ${(cell.skyMix * 100).toFixed(0)}% · haze ${(cell.haze * 100).toFixed(0)}% · ${cell.hex} · click to copy`}
                                                on:click={() => copyPaletteColor(cell.hex, index)}
                                                on:mouseenter={() => (hoveredPaletteIndex = index)}
                                                on:mouseleave={() => (hoveredPaletteIndex = null)}
                                            ></button>
                                        {/each}
                                    </div>
                                    <div class="palette-axis">
                                        <span>pure sun</span><span>sky</span>
                                        <span>haze ↓</span>
                                    </div>

                                    {#if hoveredPaletteCell}
                                        <div class="palette-hover-preview" style="background:{hoveredPaletteCell.css}">
                                            <span class="preview-label">
                                                {hoveredPaletteCell.hex} · sun
                                                {((1 - hoveredPaletteCell.skyMix) * 100).toFixed(0)}%
                                                · sky {(hoveredPaletteCell.skyMix * 100).toFixed(0)}%
                                                · haze {(hoveredPaletteCell.haze * 100).toFixed(0)}%
                                            </span>
                                        </div>
                                    {/if}

                                    {#if selectedPaletteCell}
                                        <div class="palette-detail">
                                            <div class="palette-detail-head">
                                                <span
                                                    class="detail-swatch"
                                                    style="background:{selectedPaletteCell.css}"
                                                ></span>
                                                <b>{selectedPaletteCell.hex}</b>
                                                <span>
                                                    sun {((1 - selectedPaletteCell.skyMix) * 100).toFixed(0)}%
                                                    · sky
                                                    {(selectedPaletteCell.skyMix * 100).toFixed(0)}%
                                                </span>
                                                <span>haze {(selectedPaletteCell.haze * 100).toFixed(0)}%</span>
                                                {#if copiedPaletteHex === selectedPaletteCell.hex}
                                                    <span class="copy-ok">copied</span>
                                                {/if}
                                            </div>
                                            <svg viewBox="0 0 280 52" preserveAspectRatio="none">
                                                {#each [0, 0.5, 1] as f}
                                                    <line
                                                        x1="0"
                                                        x2="280"
                                                        y1={f * 52}
                                                        y2={f * 52}
                                                        stroke="rgba(255,255,255,0.12)"
                                                        stroke-width="0.6"
                                                    />
                                                {/each}
                                                {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                                    <line
                                                        x1={f * 280}
                                                        x2={f * 280}
                                                        y1="0"
                                                        y2="52"
                                                        stroke="rgba(255,255,255,0.09)"
                                                        stroke-width="0.6"
                                                    />
                                                {/each}
                                                <polyline
                                                    points={spectrumPolyline(selectedPaletteCell.spectrum, 280, 52)}
                                                    fill="none"
                                                    stroke="#ffcf87"
                                                    stroke-width="1.2"
                                                />
                                            </svg>
                                            <div class="spectrum-axis">
                                                <span>400 nm</span><span>550</span><span>700</span>
                                            </div>
                                            {#if selectedPaletteCell.haze > 0}
                                                <div class="palette-note">
                                                    spectrum includes the flat-gray haze approximation
                                                </div>
                                            {/if}
                                        </div>
                                    {/if}
                                </div>
                            </div>
                        </div>
                    {/if}
                </div>
            {/if}
        </div>
    {/if}

    {#if selectedProfile && selectedProfile.levels.length > 1}
        <div class="skewt-panel">
            <p class="note small valid-line">
                <b>{validDateLabel}</b> <b>{validTimeLabel}</b>
                {#if selectedIndex !== null && section}
                    · selected {formatLat(section.points[selectedIndex].lat)}
                    {formatLon(section.points[selectedIndex].lon)} ·
                    {section.points[selectedIndex].distanceKm.toFixed(0)} km
                {/if}
            </p>

            <div class="profile-grid">
                <div class="skewt-col">
                    <div class="skewt-wrap">
                        <SkewT
                            profile={selectedProfile}
                            lclP={selectedLclP}
                            parcels={selectedParcels}
                            visible={parcelVisibility}
                            customParcel={customParcel}
                            onpick={pick => (customPick = pick)}
                        />
                    </div>

                    {#if selectedParcels.length === 3}
                        <div class="parcel-toggles">
                            <span class="toggle-label">Parcels</span>
                            <button
                                type="button"
                                class="parcel-toggle sb"
                                class:on={showSb}
                                aria-pressed={showSb}
                                title="show or hide the SB parcel curve"
                                on:click={() => (showSb = !showSb)}
                            >
                                SB
                            </button>
                            <button
                                type="button"
                                class="parcel-toggle mu"
                                class:on={showMu}
                                aria-pressed={showMu}
                                title="show or hide the MU parcel curve"
                                on:click={() => (showMu = !showMu)}
                            >
                                MU
                            </button>
                            <button
                                type="button"
                                class="parcel-toggle ml"
                                class:on={showMl}
                                aria-pressed={showMl}
                                title="show or hide the ML parcel curve"
                                on:click={() => (showMl = !showMl)}
                            >
                                ML
                            </button>
                        </div>
                    {/if}

                    {#if customParcel}
                        <div class="custom-parcel">
                            <div class="cp-head">
                                <b>
                                    custom parcel @ {customParcel.p.toFixed(0)} hPa ·
                                    {customParcel.t.toFixed(1)}°C
                                </b>
                                <button class="reset" on:click={() => (customPick = null)}>
                                    clear
                                </button>
                            </div>
                            <div class="cp-body">
                                surface T {customParcel.surfaceT.toFixed(1)}°C · Td
                                {customParcel.surfaceTd.toFixed(1)}°C · RH
                                {customParcel.surfaceRh.toFixed(0)}%
                            </div>
                            <div class="cp-note">
                                T from the click; moisture from the environmental Td. Mixing-ratio
                                line ends at the LCL ({customParcel.lcl.toFixed(0)} hPa).
                            </div>
                        </div>
                    {/if}

                    <p class="note small">
                        Parcels: <span class="p-sb">SB</span> · <span class="p-mu">MU</span> ·
                        <span class="p-ml">ML</span> ·
                        <span class="tw-key">Tw (gray dashed)</span> · wind barbs 4/2/20 m/s (CMA)
                    </p>
                </div>

                <div class="hodo-col">
                    <div class="hodo-wrap">
                        <Hodograph
                            levels={selectedProfile.levels}
                            motion={selectedMotion}
                            rm={selectedBunkers?.rm ?? null}
                            lm={selectedBunkers?.lm ?? null}
                            speedUnit="m/s"
                            onmotionchange={w => (manualMotion = w)}
                        />
                    </div>

                    {#if manualMotion}
                        <button class="reset wide" on:click={() => (manualMotion = null)}>
                            reset storm motion to Bunkers
                        </button>
                    {/if}

                    <div class="right-metrics">
                        <div class="metrics-header"><span>Indices &amp; parameters</span></div>

                        {#if selectedParcels.length === 3 && (showSb || showMu || showMl)}
                            <div class="metric-group">
                                <div class="group-title">CAPE / CIN</div>
                                <div class="metrics">
                                    {#if showSb}
                                        <div><span>SBCAPE</span><b>{fmt(selectedParcels[0].cape)} J/kg</b></div>
                                        <div><span>SBCIN</span><b>{fmt(selectedParcels[0].cin)} J/kg</b></div>
                                    {/if}
                                    {#if showMu}
                                        <div><span>MUCAPE</span><b>{fmt(selectedParcels[1].cape)} J/kg</b></div>
                                        <div><span>MUCIN</span><b>{fmt(selectedParcels[1].cin)} J/kg</b></div>
                                    {/if}
                                    {#if showMl}
                                        <div><span>MLCAPE</span><b>{fmt(selectedParcels[2].cape)} J/kg</b></div>
                                        <div><span>MLCIN</span><b>{fmt(selectedParcels[2].cin)} J/kg</b></div>
                                    {/if}
                                </div>
                            </div>
                        {/if}

                        <div class="metric-group">
                            <div class="group-title">Levels &amp; moisture</div>
                            <div class="metrics">
                                <div>
                                    <span>Surface p</span>
                                    <b>{fmt(selectedProfile.surfacePressure)} hPa</b>
                                </div>
                                {#if selectedParcels.length === 3}
                                    <div>
                                        <span>LCL</span>
                                        <b>{fmt(selectedLclZ / 1000, 2)} km / {fmt(selectedLclP)} hPa</b>
                                    </div>
                                {/if}
                            </div>
                        </div>

                        {#if selectedDerived}
                            <div class="metric-group">
                                <div class="group-title">Wind &amp; shear</div>
                                <div class="metrics">
                                    <div>
                                        <span>0–6 km shear</span>
                                        <b>{fmt(selectedDerived.shear06Mag, 1)} m/s</b>
                                    </div>
                                    <div>
                                        <span>0–1 km shear</span>
                                        <b>{fmt(selectedDerived.shear01Mag, 1)} m/s</b>
                                    </div>
                                    <div>
                                        <span>SRH 0–1 km</span>
                                        <b>{fmt(selectedDerived.srh01)} m²/s²</b>
                                    </div>
                                    <div>
                                        <span>SRH 0–3 km</span>
                                        <b>{fmt(selectedDerived.srh03)} m²/s²</b>
                                    </div>
                                    <div>
                                        <span>Storm motion</span>
                                        <b>
                                            {fmt(selectedMotionDir.speed, 1)} m/s @
                                            {fmt(selectedMotionDir.dir)}°
                                        </b>
                                    </div>
                                    <div>
                                        <span>Critical angle</span>
                                        <b>{fmt(selectedDerived.criticalAngle)}°</b>
                                    </div>
                                </div>
                            </div>
                        {/if}
                    </div>
                </div>
            </div>
        </div>
    {/if}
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

    .hover-line {
        position: absolute;
        top: 24px;
        bottom: 34px;
        width: 1px;
        background: rgba(255, 207, 135, 0.55);
        pointer-events: none;
    }

    .hover-info {
        position: absolute;
        z-index: 2;
        width: 216px;
        padding: 6px 8px;
        border: 1px solid rgba(255, 207, 135, 0.35);
        border-radius: 6px;
        background: rgba(18, 22, 28, 0.94);
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
        pointer-events: none;
        font-size: 11.875px;
        line-height: 1.45;

        div {
            display: flex;
            justify-content: space-between;
            gap: 8px;
        }

        span {
            opacity: 0.5;
        }

        b {
            font-weight: 500;
            white-space: nowrap;
        }

        .hover-values {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4px 8px;
            margin-top: 4px;
            padding-top: 4px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);

            > div {
                display: flex;
                flex-direction: column;
                gap: 1px;
                min-width: 0;
            }

            span {
                font-size: 9px;
                opacity: 0.45;
            }

            b {
                font-size: 10.5px;
                color: #ffcf87;
                white-space: nowrap;
            }
        }

        .below {
            margin-top: 3px;
            padding-top: 3px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            color: #ffcf87;
            opacity: 0.9;
        }
    }

    .canvas-wrap {
        position: relative;
        width: 100%;
        height: 430px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        overflow: hidden;
        background: #1c2027;

        canvas {
            display: block;
            width: 100%;
            height: 100%;
        }

        .overlay {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(20, 24, 30, 0.55);
            font-size: 15px;
            color: #ffcf87;
        }
    }

    .fire-table {
        margin-top: 12px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .fire-table-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 6px;
        align-items: baseline;
        margin-bottom: 5px;
        font-size: 13.125px;
        opacity: 0.75;

        b {
            font-size: 18.75px;
            opacity: 1;
        }

        span {
            font-size: 13.75px;
            opacity: 0.55;
        }
    }

    .cloud-cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 8px;
    }

    .cloud-card {
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.035);
        padding: 8px;
        min-width: 0;

        &.selected {
            border-color: rgba(255, 207, 135, 0.65);
            background: rgba(255, 207, 135, 0.06);
        }
    }

    .cloud-card-top {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 8px;
        margin-bottom: 5px;
    }

    .card-type {
        min-width: 0;

        b {
            display: block;
            font-size: 22px;
            line-height: 1;
        }

        span {
            display: block;
            font-size: 11px;
            opacity: 0.45;
            margin-top: 3px;
        }
    }

    .card-cloud {
        display: flex;
        align-items: baseline;
        gap: 4px;
        justify-self: end;

        b {
            font-size: 26px;
            line-height: 1;
            color: #ffcf87;
        }

        span {
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            opacity: 0.45;
        }
    }

    .card-facts {
        display: grid;
        grid-template-columns: 1.5fr 1fr 0.8fr;
        gap: 8px;
        margin-top: 4px;
        padding: 5px 0;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .card-fact {
        min-width: 0;

        span {
            display: block;
            font-size: 9px;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            opacity: 0.42;
            margin-bottom: 2px;
        }

        b {
            display: block;
            font-size: 13.5px;
            font-weight: 500;
            white-space: nowrap;
        }
    }

    .habit-stack {
        margin-top: 7px;
        padding-top: 6px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .habit-stack-title {
        font-size: 10.5px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.42;
        margin-bottom: 4px;
    }

    .habit-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
    }

    .habit-tile {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        padding: 5px 7px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.025);

        :global(svg) {
            width: 32px;
            height: 32px;
            flex: 0 0 32px;
        }
    }

    .habit-copy {
        min-width: 0;

        b {
            display: block;
            font-size: 14px;
            font-weight: 600;
            text-transform: capitalize;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .mixed {
            display: inline;
            font-size: 0.72em;
            font-weight: 400;
            color: #ffcf87;
            opacity: 0.7;
            text-transform: none;
            white-space: nowrap;
        }

        span {
            display: block;
            font-size: 10.5px;
            line-height: 1.3;
            opacity: 0.45;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
    }

    .layer-pick {
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 9px;
        background: transparent;
        color: inherit;
        font-size: 11.25px;
        padding: 1px 6px;
        cursor: pointer;
        opacity: 0.55;
        white-space: nowrap;

        &.on {
            opacity: 1;
            border-color: #ffcf87;
            background: rgba(255, 207, 135, 0.15);
            color: #ffcf87;
        }
    }

    .glow-series {
        margin-top: 7px;
    }

    .glow-series-head {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 10.8px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        opacity: 0.5;
        margin-bottom: 4px;
    }

    .glow-rail {
        display: flex;
        width: 100%;
        height: 24px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.16);
    }

    .glow-block {
        flex: 1 1 0;
        height: 100%;
        min-width: 0;
        padding: 0;
        border-radius: 0;
        border: 0;
        border-right: 1px solid rgba(255, 255, 255, 0.18);
        cursor: pointer;

        &:last-child {
            border-right: 0;
        }

        &.selected {
            outline: 2px solid #ffffff;
            outline-offset: -2px;
            z-index: 1;
        }

        &:focus-visible {
            outline: 2px solid #ffcf87;
            outline-offset: -2px;
        }
    }

    .glow-detail {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 12.6px;
    }

    .glow-detail-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
        opacity: 0.85;

        b {
            font-size: 13.8px;
            font-weight: 600;
        }

        .hex {
            font-family: ui-monospace, monospace;
            font-size: 12.6px;
            color: #ffcf87;
        }

        .blocked {
            color: #ff8a8a;
            text-transform: uppercase;
            font-size: 10.8px;
        }
    }

    .detail-swatch {
        width: 24px;
        height: 14px;
        border: 1px solid rgba(255, 255, 255, 0.35);
    }

    .glow-detail-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 12px;
        align-items: stretch;
    }

    .spectrum-box {
        display: flex;
        flex-direction: column;
    }

    .detail-title {
        font-size: 10.8px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        opacity: 0.5;
        margin-bottom: 4px;
    }

    .spectrum-box svg {
        display: block;
        width: 100%;
        flex: 1 1 auto;
        min-height: 92px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.07);
    }

    .spectrum-axis,
    .palette-axis {
        display: flex;
        justify-content: space-between;
        gap: 6px;
        font-size: 9.6px;
        opacity: 0.45;
        margin-top: 2px;
    }

    .palette-grid {
        display: grid;
        width: 100%;
        gap: 1px;
        background: rgba(255, 255, 255, 0.12);
    }

    .palette-cell {
        display: block;
        height: 18px;
        min-width: 0;
        padding: 0;
        border: 0;
        cursor: pointer;

        &.selected {
            outline: 2px solid #ffffff;
            outline-offset: -2px;
            z-index: 1;
        }

        &:focus-visible {
            outline: 2px solid #ffcf87;
            outline-offset: -2px;
        }
    }

    .palette-detail {
        margin-top: 5px;
        padding-top: 5px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 11.4px;
    }

    .palette-detail-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 3px;
        opacity: 0.85;

        b {
            font-family: ui-monospace, monospace;
            color: #ffcf87;
            font-size: 12px;
        }
    }

    .palette-detail svg {
        display: block;
        width: 100%;
        height: 52px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.07);
    }

    .palette-hover-preview {
        display: flex;
        align-items: flex-end;
        width: 100%;
        height: 40px;
        margin-top: 5px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        background-clip: padding-box;
    }

    .preview-label {
        margin: 3px;
        padding: 2px 4px;
        background: rgba(0, 0, 0, 0.58);
        color: #ffffff;
        font-size: 10.8px;
        line-height: 1.3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: calc(100% - 6px);
    }

    .copy-ok {
        color: #8fe3a3;
        font-size: 10.8px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
    }

    .palette-note {
        margin-top: 2px;
        font-size: 9.6px;
        opacity: 0.4;
    }

    @media (max-width: 620px) {
        .glow-detail-grid {
            grid-template-columns: 1fr;
        }
    }

    .glow-axis {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin-top: 2px;
        font-size: 9.6px;
        opacity: 0.45;
    }

    .glow-swatch {
        display: inline-block;
        width: 22px;
        height: 13px;
        border-radius: 2px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        vertical-align: middle;
    }

    .skewt-panel {
        margin-top: 14px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .profile-grid {
        display: grid;
        grid-template-columns: 55fr 45fr;
        gap: 10px;
        align-items: start;
    }

    .skewt-col,
    .hodo-col {
        min-width: 0;
    }

    .skewt-wrap,
    .hodo-wrap {
        width: 100%;
        border-radius: 6px;
        overflow: hidden;
        background: #1c1f24;
    }

    .hodo-wrap {
        aspect-ratio: 1 / 1;
    }

    .right-metrics {
        margin-top: 8px;
    }

    .custom-parcel {
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 5px;
        padding: 6px 8px;
        margin: 6px 0 8px;
        font-size: 11px;
        background: rgba(255, 255, 255, 0.03);

        .cp-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .cp-body {
            margin-top: 3px;
            opacity: 0.85;
        }

        .cp-note {
            margin-top: 2px;
            font-size: 9px;
            opacity: 0.5;
        }
    }

    .parcel-toggles {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 6px 0 8px;

        .toggle-label {
            font-size: 10px;
            letter-spacing: 0.02em;
            text-transform: uppercase;
            opacity: 0.5;
            margin-right: 2px;
        }

        .parcel-toggle {
            font: inherit;
            font-size: 11px;
            font-weight: 600;
            padding: 2px 11px;
            border-radius: 11px;
            cursor: pointer;
            background: transparent;
            border: 1px solid rgba(255, 255, 255, 0.16);
            color: inherit;
            opacity: 0.42;
            transition:
                opacity 0.12s ease,
                border-color 0.12s ease,
                background 0.12s ease;

            &:hover {
                opacity: 0.8;
            }

            &.on {
                opacity: 1;
            }

            &.sb.on {
                border-color: #ffb84d;
                background: rgba(255, 184, 77, 0.14);
                color: #ffd08a;
            }

            &.mu.on {
                border-color: #d17bff;
                background: rgba(209, 123, 255, 0.14);
                color: #e2b3ff;
            }

            &.ml.on {
                border-color: #7ee787;
                background: rgba(126, 231, 135, 0.13);
                color: #b6f2bc;
            }
        }
    }

    .p-sb {
        color: #ffb84d;
    }

    .p-mu {
        color: #d17bff;
    }

    .p-ml {
        color: #7ee787;
    }

    .tw-key {
        color: #9aa0a6;
    }

    .metrics-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11px;
        opacity: 0.75;
        margin: 10px 0 2px;
    }

    .metric-group {
        margin-top: 6px;
    }

    .group-title {
        font-size: 10px;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        opacity: 0.45;
        margin-bottom: 1px;
    }

    .metrics {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px 14px;
        font-size: 11px;
        margin: 2px 0 6px;

        div {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px solid rgba(255, 255, 255, 0.07);
            padding: 2px 0;
        }

        span {
            opacity: 0.6;
        }

        b {
            font-weight: 500;
            white-space: nowrap;
        }
    }

    .reset {
        background: transparent;
        color: #8fd8fb;
        border: 1px solid rgba(143, 216, 251, 0.4);
        border-radius: 3px;
        font-size: 10px;
        padding: 2px 6px;
        cursor: pointer;

        &.wide {
            display: block;
            width: 100%;
            margin: 6px 0 10px;
            padding: 6px 8px;
            font-size: 11px;
            text-align: center;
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
