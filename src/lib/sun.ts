/**
 * Local solar geometry: sunrise/sunset and the sun azimuth at those moments.
 * NOAA solar-position approximation; no network or Windy celestial payload.
 */

export interface SunEvent {
    /** UTC instant of the event. */
    time: Date;
    /** Solar azimuth at the event, degrees clockwise from local north. */
    azimuth: number;
}

export interface SunEvents {
    sunrise: SunEvent | null;
    sunset: SunEvent | null;
    /** Set when the sun does not cross the horizon on this date. */
    polar: 'day' | 'night' | null;
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

const solarDeclination = (gamma: number): number =>
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

const equationOfTime = (gamma: number): number =>
    229.18 *
    (0.000075 +
        0.001868 * Math.cos(gamma) -
        0.032077 * Math.sin(gamma) -
        0.014615 * Math.cos(2 * gamma) -
        0.040849 * Math.sin(2 * gamma));

const azimuthFromHourAngle = (latDeg: number, declRad: number, hourAngleDeg: number): number => {
    const phi = latDeg * RAD;
    const h = hourAngleDeg * RAD;
    const az =
        Math.atan2(
            Math.sin(h),
            Math.cos(h) * Math.sin(phi) - Math.tan(declRad) * Math.cos(phi),
        ) *
            DEG +
        180;
    return ((az % 360) + 360) % 360;
};

export const computeSunEvents = (lat: number, lon: number, date: Date): SunEvents => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    const start = Date.UTC(year, month, day, 0, 0, 0);
    const dayOfYear = Math.floor((start - Date.UTC(year, 0, 0)) / 86_400_000);
    const gamma = (2 * Math.PI * (dayOfYear - 1)) / 365.0;
    const decl = solarDeclination(gamma);
    const eqtime = equationOfTime(gamma);
    const phi = lat * RAD;

    const cosH =
        Math.cos(90.833 * RAD) / (Math.cos(phi) * Math.cos(decl)) -
        Math.tan(phi) * Math.tan(decl);

    if (cosH > 1) {
        return { sunrise: null, sunset: null, polar: 'night' };
    }
    if (cosH < -1) {
        return { sunrise: null, sunset: null, polar: 'day' };
    }

    const ha = Math.acos(cosH) * DEG;
    const sunriseMinutes = 720 - 4 * (lon + ha) - eqtime;
    const sunsetMinutes = 720 - 4 * (lon - ha) - eqtime;
    const sunriseTime = new Date(start + sunriseMinutes * 60_000);
    const sunsetTime = new Date(start + sunsetMinutes * 60_000);

    return {
        sunrise: {
            time: sunriseTime,
            azimuth: azimuthFromHourAngle(lat, decl, -ha),
        },
        sunset: {
            time: sunsetTime,
            azimuth: azimuthFromHourAngle(lat, decl, ha),
        },
        polar: null,
    };
};

/** Round a local wall-clock time to the nearest hour (16:31 -> 17:00). */
export const roundToLocalHour = (date: Date): Date => {
    const rounded = new Date(date);
    const addHour = rounded.getMinutes() >= 30 ? 1 : 0;
    rounded.setMinutes(0, 0, 0);
    rounded.setHours(rounded.getHours() + addHour);
    return rounded;
};

const solarGeometry = (lat: number, lon: number, date: Date) => {
    // This is an instantaneous position, so use the UTC calendar day. The
    // local date is only relevant to sunrise/sunset event selection.
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    const utcMinutes =
        date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
    const start = Date.UTC(year, month, day, 0, 0, 0);
    const dayOfYear = Math.floor((start - Date.UTC(year, 0, 0)) / 86_400_000);
    const gamma = (2 * Math.PI * (dayOfYear - 1)) / 365.0;
    const decl = solarDeclination(gamma);
    const eqtime = equationOfTime(gamma);
    const trueSolarTime = utcMinutes + eqtime + 4 * lon;
    const hourAngle = (trueSolarTime / 4 - 180) * RAD;
    return { decl, hourAngle, hourAngleDeg: hourAngle * DEG };
};

/** Solar elevation in degrees at a given instant. */
export const solarElevation = (lat: number, lon: number, date: Date): number => {
    const { decl, hourAngle } = solarGeometry(lat, lon, date);
    const phi = lat * RAD;
    const sinElev =
        Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(hourAngle);
    return Math.asin(Math.max(-1, Math.min(1, sinElev))) * DEG;
};

/** Solar azimuth in degrees clockwise from north at a given instant. */
export const solarAzimuth = (lat: number, lon: number, date: Date): number => {
    const { decl, hourAngleDeg } = solarGeometry(lat, lon, date);
    return azimuthFromHourAngle(lat, decl, hourAngleDeg);
};
