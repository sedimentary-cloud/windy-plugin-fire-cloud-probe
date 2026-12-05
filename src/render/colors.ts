/**
 * Colour scales for the cross-section raster and colour bar.
 *
 * These are presentation functions; the cross-section module only shapes the
 * field grid.
 */

import { hexToRgb, rgbToHex } from '../lib/color';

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
            return rgbToHex(
                [
                    a[0] + (b[0] - a[0]) * f,
                    a[1] + (b[1] - a[1]) * f,
                    a[2] + (b[2] - a[2]) * f,
                ],
                false,
            );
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
