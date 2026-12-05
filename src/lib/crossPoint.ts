/**
 * Convert one point-forecast payload into a cross-section sample.
 *
 * Pure: no fetching, no map, no DOM. Kept in `lib` so the loader can be tested
 * with synthetic payloads.
 */

import { detectCloudBands } from './cloudBands';
import {
    levelsFromSounding,
    nearestIndex,
    type CrossPoint,
    type LinePoint,
} from './crossSection';
import type { SoundingPayloadLike } from './soundingPayload';

export const buildCrossPoint = (
    point: LinePoint,
    payload: SoundingPayloadLike,
    targetTs: number,
): CrossPoint | null => {
    const times: number[] = payload.data?.ts ?? [];
    const idx = nearestIndex(times, targetTs);
    if (idx < 0) return null;

    const headerElevation = payload.header?.elevation;
    const elevation =
        Number.isFinite(headerElevation) && (headerElevation as number) > -500
            ? (headerElevation as number)
            : 0;

    if (!payload.sounding) return null;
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
