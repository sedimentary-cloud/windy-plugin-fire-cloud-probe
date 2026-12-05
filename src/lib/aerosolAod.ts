/**
 * Open-Meteo Air Quality API's aerosol optical depth is reported at 550 nm.
 * The API is keyless and CORS-enabled; values are dimensionless.
 */
export const OPEN_METEO_AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const OPEN_METEO_AOD_VARIABLE = 'aerosol_optical_depth';

interface AodPayload {
    hourly?: {
        time?: unknown;
        aerosol_optical_depth?: unknown;
    };
}

const roundToHour = (timestamp: number): number => Math.round(timestamp / 3_600_000) * 3_600_000;

/** Build an hourly request for the UTC date containing the target time. */
export const buildAerosolAodUrl = (lat: number, lon: number, timestamp: number): string => {
    const target = new Date(roundToHour(timestamp));
    const date = target.toISOString().slice(0, 10);
    const url = new URL(OPEN_METEO_AQ_URL);
    url.searchParams.set('latitude', lat.toFixed(4));
    url.searchParams.set('longitude', lon.toFixed(4));
    url.searchParams.set('hourly', OPEN_METEO_AOD_VARIABLE);
    url.searchParams.set('timezone', 'UTC');
    url.searchParams.set('start_date', date);
    url.searchParams.set('end_date', date);
    return url.toString();
};

/** Pick the hourly AOD value closest to, and within one hour of, the target. */
export const parseAerosolAod = (payload: unknown, timestamp: number): number | null => {
    const hourly = (payload as AodPayload | null)?.hourly;
    if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.aerosol_optical_depth)) {
        return null;
    }
    const target = roundToHour(timestamp);
    let bestValue: number | null = null;
    let bestDistance = Infinity;
    for (let i = 0; i < hourly.time.length; i++) {
        const time = hourly.time[i];
        const value = hourly.aerosol_optical_depth[i];
        if (typeof time !== 'string' || typeof value !== 'number' || !Number.isFinite(value)) {
            continue;
        }
        const sample = Date.parse(`${time}:00Z`);
        if (!Number.isFinite(sample)) continue;
        const distance = Math.abs(sample - target);
        if (distance < bestDistance) {
            bestDistance = distance;
            bestValue = value;
        }
    }
    // Do not use a far-away sample if the requested hour is unavailable.
    if (bestValue === null || bestDistance > 3_600_000) return null;
    return Math.min(5, Math.max(0, bestValue));
};
