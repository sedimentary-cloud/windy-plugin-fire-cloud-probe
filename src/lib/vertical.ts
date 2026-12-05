/**
 * Vertical interpolation helpers shared by the cross-section, cloud-band and
 * cloud-table modules. Values are linearly interpolated in geometric height
 * with zero hold outside a sounding's native range.
 */

import type { Level } from './crossSection';

/**
 * Interpolate one field at a geometric height.
 *
 * Only levels with a finite value for `key` participate. Outside the valid
 * range the nearest boundary value is held ("zero hold"). Returns null when
 * the sounding has no usable value for that field.
 */
export const valueAtZ = (levels: Level[], z: number, key: keyof Level): number | null => {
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
