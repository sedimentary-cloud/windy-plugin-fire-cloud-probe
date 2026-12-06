/**
 * Display formatters shared by the plugin and its child components.
 * Pure string formatting; no DOM and no Windy imports.
 */

import { currentLocale } from './i18n';
import { roundToLocalHour } from './sun';

export const toLocalLabel = (ts: number): string =>
    Number.isFinite(ts)
        ? new Date(ts).toLocaleString(currentLocale(), {
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
          })
        : '–';

export const formatLat = (lat: number): string =>
    `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'}`;

export const formatLon = (lon: number): string =>
    `${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;

export const formatValue = (value: number | null, digits: number, unit: string): string =>
    value === null ? '–' : `${value.toFixed(digits)} ${unit}`;

export const fmt = (value: number | undefined | null, digits = 0): string =>
    value !== undefined && value !== null && Number.isFinite(value)
        ? value.toFixed(digits)
        : '–';

export const formatWind = (speed: number | null, direction: number | null): string =>
    speed === null || direction === null
        ? '–'
        : `${speed.toFixed(1)} m/s · ${Math.round(direction)}°`;

export const formatSunTime = (date: Date | null | undefined): string =>
    date ? date.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' }) : '—';

export const formatSunJump = (date: Date | null | undefined): string => {
    if (!date) return '—';
    const rounded = roundToLocalHour(date);
    const actual = formatSunTime(date);
    const target = formatSunTime(rounded);
    return actual === target ? actual : `${actual} → ${target}`;
};

export const formatSunDate = (date: Date | null | undefined): string =>
    date ? date.toLocaleDateString(currentLocale(), { month: 'short', day: '2-digit' }) : '—';

export const formatSunDateShort = (date: Date | null | undefined): string => {
    if (!date) return '—';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
};

export const formatSunJumpTime = (date: Date | null | undefined): string =>
    date ? formatSunTime(roundToLocalHour(date)) : '—';

export const formatClockSeconds = (time: number | null): string =>
    time !== null
        ? new Date(time).toLocaleTimeString(currentLocale(), {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
          })
        : '—';

export const formatFullTime = (time: number | null): string =>
    time
        ? new Date(time).toLocaleString(currentLocale(), {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
          })
        : '—';

export const spectrumPolyline = (spectrum: number[], width = 280, height = 64): string => {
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

/** Closed area under the spectrum line, ready for a gradient fill. */
export const spectrumAreaPath = (
    spectrum: number[],
    width = 280,
    height = 64,
): string => {
    const points = spectrumPolyline(spectrum, width, height);
    if (!points) return `M0,${height} L${width},${height} Z`;
    return `M0,${height} L${points.split(' ').join(' L')} L${width},${height} Z`;
};

export const toInputValue = (ts: number): string => {
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours(),
    )}:${pad(d.getMinutes())}`;
};
