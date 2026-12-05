/**
 * Cross-section geometry and data shaping for the prototype.
 * Pure functions only; fetching and drawing live elsewhere.
 */

import { stabilityMarginKPerKm } from './stability';

export interface LatLon {
    lat: number;
    lon: number;
}

export interface LinePoint extends LatLon {
    distanceKm: number;
}

export interface Level {
    p: number;
    z: number;
    t: number;
    td: number;
    rh: number;
    cloud: number;
    wind: number;
    windDir: number;
}

export interface CloudBand {
    lowZ: number;
    highZ: number;
    peakZ: number;
    peakCloud: number;
}

export interface CrossPoint extends LinePoint {
    elevation: number;
    validTs: number;
    levels: Level[];
    cloudBands?: CloudBand[];
}

export interface CrossSection {
    points: CrossPoint[];
    /** Uniform geometric height axis, MSL, ascending. */
    heights: number[];
    maxHeightM: number;
    totalKm: number;
    start: LatLon;
    end: LatLon;
    /** t / rh / cloud are [height][point], null = missing or below terrain. */
    t: Array<Array<number | null>>;
    rh: Array<Array<number | null>>;
    cloud: Array<Array<number | null>>;
    wind: Array<Array<number | null>>;
    windDir: Array<Array<number | null>>;
    /** Γ_moist − Γ_environment at every 250 m cell, K/km. */
    stability: Array<Array<number | null>>;
    validTs: number;
    minTs: number;
    maxTs: number;
    failures: number;
}

export const CROSS_POINTS = 21;
export const TARGET_KM = 1000;
export const HEIGHT_STEP_M = 250;
export const MAX_HEIGHT_M = 16000;
export const HEIGHTS = Array.from(
    { length: Math.round(MAX_HEIGHT_M / HEIGHT_STEP_M) + 1 },
    (_, i) => i * HEIGHT_STEP_M,
);

const EARTH_RADIUS_M = 6371000;

/** Geopotential height (m) -> geometric height (m MSL). */
export const geopotentialToGeometric = (h: number): number =>
    h < EARTH_RADIUS_M ? (EARTH_RADIUS_M * h) / (EARTH_RADIUS_M - h) : h;

/** Standard-atmosphere geopotential height fallback when gh-<level> is absent. */
export const geopotentialHeightFromPressure = (p: number): number =>
    44330 * (1 - Math.pow(Math.max(1, p) / 1013.25, 0.1903));

export const haversineKm = (a: LatLon, b: LatLon): number => {
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

const normalizeLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180;

const WGS84_A_KM = 6378.137;
const WGS84_B_KM = 6356.752314245;

/** Local Gaussian radius of the WGS84 ellipsoid (km). */
export const localEarthRadiusKm = (latDeg: number): number => {
    const phi = (latDeg * Math.PI) / 180;
    const a2 = WGS84_A_KM * WGS84_A_KM;
    const b2 = WGS84_B_KM * WGS84_B_KM;
    const c2 = Math.cos(phi) ** 2;
    const s2 = Math.sin(phi) ** 2;
    return Math.sqrt((a2 * a2 * c2 + b2 * b2 * s2) / (a2 * c2 + b2 * s2));
};

/** Point reached from start along a great circle, initial bearing, distance. */
export const destinationPoint = (
    start: LatLon,
    bearingDeg: number,
    distanceKm: number,
    radiusKm = localEarthRadiusKm(start.lat),
): LatLon => {
    const delta = distanceKm / Math.max(1, radiusKm);
    const theta = (bearingDeg * Math.PI) / 180;
    const phi1 = (start.lat * Math.PI) / 180;
    const lambda1 = (start.lon * Math.PI) / 180;
    const sinPhi2 = Math.max(
        -1,
        Math.min(1, Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta)),
    );
    const phi2 = Math.asin(sinPhi2);
    const lambda2 =
        lambda1 +
        Math.atan2(
            Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
            Math.cos(delta) - Math.sin(phi1) * sinPhi2,
        );
    return {
        lat: (phi2 * 180) / Math.PI,
        lon: normalizeLon((lambda2 * 180) / Math.PI),
    };
};

/** Sample a great circle from a point along an initial bearing. */
export const sampleGreatCircle = (
    start: LatLon,
    bearingDeg: number,
    distanceKm: number,
    count = CROSS_POINTS,
): LinePoint[] => {
    const n = Math.max(2, Math.round(count));
    const radiusKm = localEarthRadiusKm(start.lat);
    const out: LinePoint[] = [];
    for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const point = destinationPoint(start, bearingDeg, distanceKm * f, radiusKm);
        out.push({ ...point, distanceKm: distanceKm * f });
    }
    return out;
};

/** Interpolate a lat/lon along the sampled line by distance from origin. */
export const positionAtDistance = (points: LinePoint[], distanceKm: number): LatLon | null => {
    if (points.length === 0) return null;
    if (distanceKm <= points[0].distanceKm) {
        return { lat: points[0].lat, lon: points[0].lon };
    }
    const last = points[points.length - 1];
    if (distanceKm >= last.distanceKm) {
        return { lat: last.lat, lon: last.lon };
    }
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        if (distanceKm >= a.distanceKm && distanceKm <= b.distanceKm) {
            const span = b.distanceKm - a.distanceKm;
            const f = span > 0 ? (distanceKm - a.distanceKm) / span : 0;
            let dLon = b.lon - a.lon;
            if (dLon > 180) dLon -= 360;
            if (dLon < -180) dLon += 360;
            return {
                lat: a.lat + (b.lat - a.lat) * f,
                lon: normalizeLon(a.lon + dLon * f),
            };
        }
    }
    return { lat: last.lat, lon: last.lon };
};

/** Interpolate terrain elevation along the sampled line. */
export const elevationAtDistance = (
    points: Array<{ distanceKm: number; elevation: number }>,
    distanceKm: number,
): number | null => {
    if (points.length === 0) return null;
    if (distanceKm <= points[0].distanceKm) return points[0].elevation;
    const last = points[points.length - 1];
    if (distanceKm >= last.distanceKm) return last.elevation;
    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        if (distanceKm >= a.distanceKm && distanceKm <= b.distanceKm) {
            const span = b.distanceKm - a.distanceKm;
            const f = span > 0 ? (distanceKm - a.distanceKm) / span : 0;
            return a.elevation + (b.elevation - a.elevation) * f;
        }
    }
    return last.elevation;
};

export const nearestIndex = (times: number[], target: number): number => {
    if (times.length === 0) return -1;
    let best = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < times.length; i++) {
        const d = Math.abs(times[i] - target);
        if (d < bestDiff) {
            bestDiff = d;
            best = i;
        }
    }
    return best;
};

const valueAtZ = (levels: Level[], z: number, key: keyof Level): number | null => {
    const sorted = levels
        .filter(l => Number.isFinite(l[key] as number))
        .sort((a, b) => a.z - b.z);
    if (sorted.length === 0) return null;
    // zero hold: outside the native vertical range, keep the boundary value.
    if (z <= sorted[0].z) return sorted[0][key] as number;
    if (z >= sorted[sorted.length - 1].z) return sorted[sorted.length - 1][key] as number;

    for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        if (z >= a.z && z <= b.z) {
            if (a.z === b.z) return a[key] as number;
            const f = (z - a.z) / (b.z - a.z);
            const av = a[key] as number;
            const bv = b[key] as number;
            return av + (bv - av) * f;
        }
    }
    return null;
};

/** Convert raw sounding arrays at one index into levels. */
export const levelsFromSounding = (
    sounding: Record<string, number[] | undefined>,
    idx: number,
): Level[] => {
    const out: Level[] = [];
    for (const key of Object.keys(sounding)) {
        const m = /^temp-(\d+)h$/.exec(key);
        if (!m) continue;
        const p = Number(m[1]);
        if (!Number.isFinite(p)) continue;
        const levelKey = `${p}h`;
        const tK = sounding[`temp-${levelKey}`]?.[idx];
        const tdK = sounding[`dewPoint-${levelKey}`]?.[idx];
        const rh = sounding[`rh-${levelKey}`]?.[idx];
        const cloud = sounding[`cloud-${levelKey}`]?.[idx];
        const gh = sounding[`gh-${levelKey}`]?.[idx];
        const wind = sounding[`wind-${levelKey}`]?.[idx];
        const windDir = sounding[`windDir-${levelKey}`]?.[idx];
        if (!Number.isFinite(tK) || (tK as number) <= 0) continue;
        const t = (tK as number) - 273.15;
        const td = Number.isFinite(tdK) ? (tdK as number) - 273.15 : NaN;
        if (!Number.isFinite(td) && !Number.isFinite(rh)) continue;

        // gh-<level> is geopotential height MSL. If it is absent, derive a
        // standard-atmosphere geopotential height from pressure, then convert
        // to geometric height. Keep z as MSL: the terrain mask uses elevation.
        const geopotential = Number.isFinite(gh) && (gh as number) > -500
            ? (gh as number)
            : geopotentialHeightFromPressure(p);
        const z = geopotentialToGeometric(geopotential);
        if (!Number.isFinite(z) || z < -500 || z > 30000) continue;

        out.push({
            p,
            z,
            t,
            td,
            rh: Number.isFinite(rh) ? (rh as number) : NaN,
            cloud: Number.isFinite(cloud) ? Math.max(0, Math.min(100, cloud as number)) : NaN,
            wind: Number.isFinite(wind) ? (wind as number) : NaN,
            windDir: Number.isFinite(windDir) ? (windDir as number) : NaN,
        });
    }
    return out.sort((a, b) => a.z - b.z);
};

export const buildCrossSection = (
    start: LatLon,
    end: LatLon,
    points: CrossPoint[],
    failures = 0,
): CrossSection => {
    const totalKm = Math.max(
        points.length > 0 ? points[points.length - 1].distanceKm : 0,
        haversineKm(start, end),
    );
    const t: Array<Array<number | null>> = [];
    const rh: Array<Array<number | null>> = [];
    const cloud: Array<Array<number | null>> = [];
    const wind: Array<Array<number | null>> = [];
    const windDir: Array<Array<number | null>> = [];
    const stability: Array<Array<number | null>> = [];

    for (const height of HEIGHTS) {
        const rowT: Array<number | null> = [];
        const rowRh: Array<number | null> = [];
        const rowCloud: Array<number | null> = [];
        const rowWind: Array<number | null> = [];
        const rowWindDir: Array<number | null> = [];
        const rowStability: Array<number | null> = [];
        for (const point of points) {
            if (height < point.elevation) {
                rowT.push(null);
                rowRh.push(null);
                rowCloud.push(null);
                rowWind.push(null);
                rowWindDir.push(null);
                rowStability.push(null);
            } else {
                rowT.push(valueAtZ(point.levels, height, 't'));
                rowRh.push(valueAtZ(point.levels, height, 'rh'));
                rowCloud.push(valueAtZ(point.levels, height, 'cloud'));
                rowWind.push(valueAtZ(point.levels, height, 'wind'));
                rowWindDir.push(valueAtZ(point.levels, height, 'windDir'));
                rowStability.push(stabilityMarginKPerKm(point.levels, height));
            }
        }
        t.push(rowT);
        rh.push(rowRh);
        cloud.push(rowCloud);
        wind.push(rowWind);
        windDir.push(rowWindDir);
        stability.push(rowStability);
    }

    const valid = points.filter(p => Number.isFinite(p.validTs)).map(p => p.validTs);
    return {
        points,
        heights: HEIGHTS,
        maxHeightM: MAX_HEIGHT_M,
        totalKm,
        start,
        end,
        t,
        rh,
        cloud,
        wind,
        windDir,
        stability,
        validTs: valid.length > 0 ? Math.min(...valid) : NaN,
        minTs: valid.length > 0 ? Math.min(...valid) : NaN,
        maxTs: valid.length > 0 ? Math.max(...valid) : NaN,
        failures,
    };
};

export const temperatureColor = (t: number): string => {
    const stops: Array<[number, [number, number, number]]> = [
        [-60, [43, 76, 192]],
        [-40, [70, 130, 220]],
        [-20, [120, 185, 245]],
        [0, [245, 245, 245]],
        [15, [255, 209, 102]],
        [30, [215, 48, 39]],
    ];
    if (!Number.isFinite(t)) return '#000';
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
        if (t >= stops[i][0] && t <= stops[i + 1][0]) {
            a = stops[i];
            b = stops[i + 1];
            break;
        }
    }
    const f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
    const c = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
};

export type CrossVariable = 't' | 'rh' | 'cloud';

/**
 * Bilinear sample of the rendered field at a distance/height. Missing or
 * below-terrain corners are ignored; if all corners are missing, returns null.
 */
export const fieldValueAt = (
    section: CrossSection,
    variable: CrossVariable,
    distanceKm: number,
    heightM: number,
): number | null => {
    const points = section.points;
    const heights = section.heights;
    if (points.length === 0 || heights.length === 0) return null;

    let i = 0;
    while (i < points.length - 1 && distanceKm > points[i + 1].distanceKm) i++;
    const i1 = Math.min(points.length - 1, i + 1);
    const spanX = points[i1].distanceKm - points[i].distanceKm;
    const fx = spanX > 0 ? Math.max(0, Math.min(1, (distanceKm - points[i].distanceKm) / spanX)) : 0;

    let j = 0;
    while (j < heights.length - 1 && heightM > heights[j + 1]) j++;
    const j1 = Math.min(heights.length - 1, j + 1);
    const spanY = heights[j1] - heights[j];
    const fy = spanY > 0 ? Math.max(0, Math.min(1, (heightM - heights[j]) / spanY)) : 0;

    const field = variable === 't' ? section.t : variable === 'rh' ? section.rh : section.cloud;
    const corners: Array<[number | null, number]> = [
        [field[j]?.[i] ?? null, (1 - fx) * (1 - fy)],
        [field[j]?.[i1] ?? null, fx * (1 - fy)],
        [field[j1]?.[i] ?? null, (1 - fx) * fy],
        [field[j1]?.[i1] ?? null, fx * fy],
    ];
    let sum = 0;
    let weight = 0;
    for (const [value, w] of corners) {
        if (value === null || !Number.isFinite(value) || w <= 0) continue;
        sum += value * w;
        weight += w;
    }
    return weight > 0 ? sum / weight : null;
};

export interface WindAt {
    speed: number | null;
    direction: number | null;
}

/** Bilinear wind speed and circularly interpolated direction at a point. */
export const windAt = (
    section: CrossSection,
    distanceKm: number,
    heightM: number,
): WindAt => {
    const points = section.points;
    const heights = section.heights;
    if (points.length === 0 || heights.length === 0) {
        return { speed: null, direction: null };
    }

    let i = 0;
    while (i < points.length - 1 && distanceKm > points[i + 1].distanceKm) i++;
    const i1 = Math.min(points.length - 1, i + 1);
    const spanX = points[i1].distanceKm - points[i].distanceKm;
    const fx = spanX > 0 ? Math.max(0, Math.min(1, (distanceKm - points[i].distanceKm) / spanX)) : 0;

    let j = 0;
    while (j < heights.length - 1 && heightM > heights[j + 1]) j++;
    const j1 = Math.min(heights.length - 1, j + 1);
    const spanY = heights[j1] - heights[j];
    const fy = spanY > 0 ? Math.max(0, Math.min(1, (heightM - heights[j]) / spanY)) : 0;

    const corners: Array<{ speed: number | null; dir: number | null; w: number }> = [
        { speed: section.wind[j]?.[i] ?? null, dir: section.windDir[j]?.[i] ?? null, w: (1 - fx) * (1 - fy) },
        { speed: section.wind[j]?.[i1] ?? null, dir: section.windDir[j]?.[i1] ?? null, w: fx * (1 - fy) },
        { speed: section.wind[j1]?.[i] ?? null, dir: section.windDir[j1]?.[i] ?? null, w: (1 - fx) * fy },
        { speed: section.wind[j1]?.[i1] ?? null, dir: section.windDir[j1]?.[i1] ?? null, w: fx * fy },
    ];

    let speedSum = 0;
    let speedWeight = 0;
    let sinSum = 0;
    let cosSum = 0;
    let dirWeight = 0;
    for (const corner of corners) {
        if (corner.w <= 0) continue;
        if (corner.speed !== null && Number.isFinite(corner.speed)) {
            speedSum += corner.speed * corner.w;
            speedWeight += corner.w;
        }
        if (corner.dir !== null && Number.isFinite(corner.dir)) {
            const rad = (corner.dir * Math.PI) / 180;
            sinSum += Math.sin(rad) * corner.w;
            cosSum += Math.cos(rad) * corner.w;
            dirWeight += corner.w;
        }
    }

    return {
        speed: speedWeight > 0 ? speedSum / speedWeight : null,
        direction:
            dirWeight > 0
                ? (((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360)
                : null,
    };
};

/** RH colour stops, including supersaturation above 100 %. */
export const RH_STOPS: Array<[number, string]> = [
    [0, '#c8a24a'],
    [20, '#e4d3a2'],
    [40, '#fdfdfb'],
    [60, '#f3f9f5'],
    [70, '#cfe8da'],
    [79.9, '#8ccdaa'],
    [80, '#79c8e0'],
    [100, '#2c5c99'],
    [103, '#8c5a86'],
    [105, '#c0504d'],
];

const hexToRgb = (hex: string): [number, number, number] => {
    const v = hex.replace('#', '');
    return [
        parseInt(v.slice(0, 2), 16),
        parseInt(v.slice(2, 4), 16),
        parseInt(v.slice(4, 6), 16),
    ];
};

const rgbToHex = (rgb: [number, number, number]): string =>
    `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Piecewise-linear RGB interpolation between the RH stops. */
export const humidityColor = (rh: number): string => {
    if (!Number.isFinite(rh)) return '#000000';
    if (rh <= RH_STOPS[0][0]) return RH_STOPS[0][1];
    if (rh >= RH_STOPS[RH_STOPS.length - 1][0]) {
        return RH_STOPS[RH_STOPS.length - 1][1];
    }
    for (let i = 0; i < RH_STOPS.length - 1; i++) {
        const [r0, c0] = RH_STOPS[i];
        const [r1, c1] = RH_STOPS[i + 1];
        if (rh >= r0 && rh <= r1) {
            const f = r1 === r0 ? 0 : (rh - r0) / (r1 - r0);
            const a = hexToRgb(c0);
            const b = hexToRgb(c1);
            return rgbToHex([
                a[0] + (b[0] - a[0]) * f,
                a[1] + (b[1] - a[1]) * f,
                a[2] + (b[2] - a[2]) * f,
            ]);
        }
    }
    return RH_STOPS[RH_STOPS.length - 1][1];
};

export const cloudColor = (cloud: number): string => {
    if (!Number.isFinite(cloud)) return '#000';
    const f = Math.max(0, Math.min(1, cloud / 100));
    const v = Math.round(30 + f * 220);
    return `rgb(${v},${v + 4},${Math.min(255, v + 12)})`;
};
