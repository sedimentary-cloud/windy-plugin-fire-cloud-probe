/**
 * Fire-cloud glow series: choose the relevant sunrise/sunset event and build
 * the 50 cloud-base light paths shown in the GLOW rail.
 *
 * Pure; the canvas renderer only consumes the resulting `FireRay[]`.
 */

import type { CloudTableRow } from './cloudTable';
import type { CrossSection } from './crossSection';
import {
    DEFAULT_CLOUD_OVERLAP_POINTS,
    DEFAULT_CLOUD_PHASE_POINTS,
    type CloudOverlapPoint,
    type CloudPhasePoint,
} from './cloudOverlap';
import {
    computeGlowSeries,
    computeGlowSeriesAtElevations,
    maxVertexElevationDeg,
    type AerosolOptions,
    type FireRay,
} from './fireCloud';
import { solarElevation, type SunEvent, type SunEvents } from './sun';

export const GLOW_CURVE_COUNT = 50;
export const GLOW_FIRST_ELEVATION_DEG = -0.1;

const SOLAR_SAMPLE_COUNT = 361;
const SOLAR_SAMPLE_STEP_MS = 60_000;

export interface SunEventChoice {
    type: 'sunrise' | 'sunset';
    event: SunEvent;
}

/** Nearest sunrise/sunset to the target time; exact ties prefer sunset. */
export const pickSunEvent = (
    sunEvents: SunEvents | null,
    targetTs: number,
): SunEventChoice | null => {
    if (!sunEvents) return null;
    const options: SunEventChoice[] = [];
    if (sunEvents.sunrise) options.push({ type: 'sunrise', event: sunEvents.sunrise });
    if (sunEvents.sunset) options.push({ type: 'sunset', event: sunEvents.sunset });
    if (options.length === 0) return null;

    const target = targetTs || Date.now();
    let best = options[options.length - 1];
    let bestDiff = Number.POSITIVE_INFINITY;
    for (const option of options) {
        const diff = Math.abs(option.event.time.getTime() - target);
        if (diff < bestDiff || (diff === bestDiff && option.type === 'sunset')) {
            bestDiff = diff;
            best = option;
        }
    }
    return best;
};

export interface ManualGlowSeriesOptions {
    section: CrossSection;
    baseZ: number;
    aerosol: AerosolOptions;
    overlap?: readonly CloudOverlapPoint[];
    phase?: readonly CloudPhasePoint[];
}

/** 50 explicit-elevation rays from 0° down to the terrain/horizon limit. */
export const buildGlowSeriesForBase = (options: ManualGlowSeriesOptions): FireRay[] => {
    const { section, baseZ, aerosol } = options;
    const overlap = options.overlap ?? DEFAULT_CLOUD_OVERLAP_POINTS;
    const phase = options.phase ?? DEFAULT_CLOUD_PHASE_POINTS;
    const lastElevation = Math.min(0, maxVertexElevationDeg(baseZ));
    const targets = Array.from({ length: GLOW_CURVE_COUNT }, (_, index) =>
        (lastElevation * index) / (GLOW_CURVE_COUNT - 1),
    );
    return computeGlowSeriesAtElevations(
        section,
        baseZ,
        targets,
        aerosol,
        overlap,
        phase,
    );
};

export interface GlowSeriesOptions {
    section: CrossSection;
    /** Only `baseZ` (m AGL) is read from the cloud-table row. */
    row: Pick<CloudTableRow, 'baseZ'>;
    event: SunEventChoice;
    /** Clicked cloud-base height in m MSL; overrides `row.baseZ + elevation`. */
    manualBaseZ: number | null;
    aerosol: AerosolOptions;
    overlap?: readonly CloudOverlapPoint[];
    phase?: readonly CloudPhasePoint[];
}

export const buildGlowSeriesForLayer = (options: GlowSeriesOptions): FireRay[] => {
    const { section, row, event, manualBaseZ, aerosol } = options;
    const overlap = options.overlap ?? DEFAULT_CLOUD_OVERLAP_POINTS;
    const phase = options.phase ?? DEFAULT_CLOUD_PHASE_POINTS;
    const origin = section.points.find(point => point.distanceKm <= 1);
    if (!origin) return [];

    const eventMs = event.event.time.getTime();
    const baseZ = manualBaseZ ?? row.baseZ + origin.elevation;

    // Limit the family to vertex positions between x=0 and the horizon
    // sqrt(2Rh). maxVertexElevationDeg is negative for below-horizon sun.
    const lastElevation = Math.min(GLOW_FIRST_ELEVATION_DEG, maxVertexElevationDeg(baseZ));
    const targets = Array.from({ length: GLOW_CURVE_COUNT }, (_, index) =>
        GLOW_FIRST_ELEVATION_DEG +
        ((lastElevation - GLOW_FIRST_ELEVATION_DEG) * index) / (GLOW_CURVE_COUNT - 1),
    );

    // Sunrise/sunset event times use the apparent horizon (~-0.8°), so a
    // target like -0.1° can be on either side of the event. Search both sides
    // and let the elevation interpolation pick the closest time.
    const samples = Array.from({ length: SOLAR_SAMPLE_COUNT }, (_, index) => {
        const time = eventMs + (index - (SOLAR_SAMPLE_COUNT - 1) / 2) * SOLAR_SAMPLE_STEP_MS;
        return {
            time,
            elevation: solarElevation(origin.lat, origin.lon, new Date(time)),
        };
    }).sort((a, b) => a.elevation - b.elevation);

    const timeAtElevation = (target: number): number => {
        if (target <= samples[0].elevation) return samples[0].time;
        const last = samples[samples.length - 1];
        if (target >= last.elevation) return last.time;
        for (let i = 0; i < samples.length - 1; i++) {
            const a = samples[i];
            const b = samples[i + 1];
            if (target >= a.elevation && target <= b.elevation) {
                const span = b.elevation - a.elevation;
                const fraction = span > 1e-9 ? (target - a.elevation) / span : 0;
                return a.time + fraction * (b.time - a.time);
            }
        }
        return eventMs;
    };

    const times = targets.map(timeAtElevation);
    return computeGlowSeries(
        section,
        baseZ,
        [...new Set(times)].sort((a, b) => a - b),
        aerosol,
        overlap,
        phase,
    );
};
