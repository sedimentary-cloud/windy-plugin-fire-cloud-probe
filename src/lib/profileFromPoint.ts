import type { CrossPoint } from './crossSection';
import type { Profile } from './profile';
import {
    dewPointFromVapourPressure,
    satVapourPressure,
    toUV,
    type ProfileLevel,
} from './thermo';

/** Convert one cross-section sounding (MSL heights) into a Skew-T profile (AGL). */
export const profileFromCrossPoint = (point: CrossPoint): Profile => {
    const levels: ProfileLevel[] = [];
    for (const level of [...point.levels].sort((a, b) => a.z - b.z)) {
        if (!Number.isFinite(level.p) || !Number.isFinite(level.t) || !Number.isFinite(level.z)) {
            continue;
        }
        let td = level.td;
        if (!Number.isFinite(td)) {
            if (!Number.isFinite(level.rh)) continue;
            td = dewPointFromVapourPressure(
                (level.rh / 100) * satVapourPressure(level.t),
            );
        }
        const zAgl = level.z - point.elevation;
        // The model can return pressure levels below the terrain. The Skew-T
        // and every CAPE/parcel calculation must ignore them.
        if (!Number.isFinite(zAgl) || zAgl < -1 || zAgl > 20000) continue;
        const ws = Number.isFinite(level.wind) ? level.wind : 0;
        const wd = Number.isFinite(level.windDir) ? level.windDir : 0;
        const { u, v } = toUV(ws, wd);
        levels.push({
            p: level.p,
            z: Math.max(0, zAgl),
            t: level.t,
            td,
            rh: Number.isFinite(level.rh) ? level.rh : 0,
            ws,
            wd,
            u,
            v,
        });
    }

    return {
        levels,
        elevation: point.elevation,
        surfacePressure: levels[0]?.p ?? 1000,
        ts: point.validTs,
    };
};
