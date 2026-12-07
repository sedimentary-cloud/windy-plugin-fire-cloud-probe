import type { CloudBand, Level } from './crossSection';
import { valueAtZ } from './vertical';
import {
    cloudClearTransition,
    cloudOverlapAt,
    cloudPhaseTransmission,
    DEFAULT_CLOUD_PHASE_POINTS,
    type CloudOverlapPoint,
    type CloudPhasePoint,
} from './cloudOverlap';

export interface CloudBandOptions {
    /** Minimum local peak cloud cover (%). */
    minPeak: number;
    /** Fraction of the peak used for the half-maximum boundary. */
    halfFactor: number;
    /** Absolute cloud-cover boundary (%). */
    edgeAbs: number;
    /** Vertical sampling step for finding boundaries (m). */
    stepM: number;
}

export const DEFAULT_CLOUD_BAND_OPTIONS: CloudBandOptions = {
    minPeak: 1,
    halfFactor: 0.5,
    edgeAbs: 30,
    stepM: 25,
};

const interpolateCloud = (levels: Level[], z: number): number | null =>
    valueAtZ(levels, z, 'cloud');

/**
 * Identify cloud intervals at one sounding. Cloud is linearly interpolated
 * along geometric height; a peak > minPeak is expanded to the wider of
 * half-peak and absolute edgeAbs, then overlapping intervals are merged.
 */
export const detectCloudBands = (
    levels: Level[],
    options: Partial<CloudBandOptions> = {},
): CloudBand[] => {
    const opt = { ...DEFAULT_CLOUD_BAND_OPTIONS, ...options };
    const valid = levels
        .filter(l => Number.isFinite(l.cloud) && Number.isFinite(l.z))
        .sort((a, b) => a.z - b.z);
    if (valid.length < 2) return [];
    const zMin = valid[0].z;
    const zMax = valid[valid.length - 1].z;
    const span = zMax - zMin;
    if (span <= 0) return [];

    const n = Math.max(2, Math.ceil(span / Math.max(1, opt.stepM)));
    const zs: number[] = [];
    const clouds: number[] = [];
    for (let i = 0; i <= n; i++) {
        const z = zMin + (span * i) / n;
        const cloud = interpolateCloud(valid, z);
        if (cloud === null) continue;
        zs.push(z);
        clouds.push(cloud);
    }
    if (zs.length < 3) return [];

    const raw: CloudBand[] = [];
    for (let i = 0; i < clouds.length; i++) {
        const peak = clouds[i];
        if (peak < opt.minPeak) continue;
        // Include maxima sitting on the first/last sample (surface/top
        // boundary) and plateaus: both neighbours are allowed to be equal.
        const leftOk = i === 0 || peak >= clouds[i - 1];
        const rightOk = i === clouds.length - 1 || peak >= clouds[i + 1];
        if (!(leftOk && rightOk)) continue;

        // Wider of half-peak and absolute 30%: use the lower threshold.
        const threshold = Math.min(peak * opt.halfFactor, opt.edgeAbs);
        let low = i;
        let high = i;
        while (low > 0 && clouds[low - 1] >= threshold) low--;
        while (high < clouds.length - 1 && clouds[high + 1] >= threshold) high++;
        raw.push({
            lowZ: zs[low],
            highZ: zs[high],
            peakZ: zs[i],
            peakCloud: peak,
        });
    }

    raw.sort((a, b) => a.lowZ - b.lowZ);
    const merged: CloudBand[] = [];
    for (const band of raw) {
        const prev = merged[merged.length - 1];
        if (prev && band.lowZ <= prev.highZ + opt.stepM) {
            prev.highZ = Math.max(prev.highZ, band.highZ);
            if (band.peakCloud > prev.peakCloud) {
                prev.peakCloud = band.peakCloud;
                prev.peakZ = band.peakZ;
            }
        } else {
            merged.push({ ...band });
        }
    }
    return merged;
};


/**
 * Effective cloud amount of a vertical column through a detected band.
 *
 * This is the vertical-only application of the same two-state ER/Markov
 * model used by the fire-ray cloud extinction: horizontal separation is
 * exactly 0, so only Lv controls the transition, and each in-cloud segment
 * is attenuated by the temperature-dependent phase extinction. The result
 * is `1 - (pClear + pCloudTransmitted)`, i.e. one minus the total vertical
 * transmittance, not a peak or a simple mean.
 */
export const verticalCloudCover = (
    levels: Level[],
    lowZ: number,
    highZ: number,
    overlap: readonly CloudOverlapPoint[],
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
): number | null => {
    const valid = levels
        .filter(l => Number.isFinite(l.cloud) && Number.isFinite(l.z))
        .sort((a, b) => a.z - b.z);
    if (valid.length < 2 || !(highZ > lowZ)) return null;

    const span = highZ - lowZ;
    const count = Math.max(2, Math.ceil(span / 25));
    const first = interpolateCloud(valid, lowZ);
    if (first === null) return null;

    let previousCloud = Math.max(0, Math.min(1, first / 100));
    let previousZ = lowZ;
    // The layer boundary already carries the model cloud fraction. Starting
    // in a stationary state avoids assuming that the column is clear exactly
    // at the detected cloud base.
    let pClear = 1 - previousCloud;
    let pCloud = previousCloud;

    for (let i = 1; i <= count; i++) {
        const z = lowZ + (span * i) / count;
        const cloud = interpolateCloud(valid, z);
        if (cloud === null) continue;
        const fraction = Math.max(0, Math.min(1, cloud / 100));
        const dzM = z - previousZ;
        const temperature = valueAtZ(valid, z, 't');
        const transition = cloudClearTransition(
            previousCloud,
            fraction,
            0,
            dzM,
            cloudOverlapAt(overlap, temperature),
        );
        const transmission = cloudPhaseTransmission(phase, temperature, dzM / 1000);
        const nextClear = pClear * (1 - transition.a) + pCloud * transition.b;
        const nextCloud =
            (pClear * transition.a + pCloud * (1 - transition.b)) * transmission;
        pClear = nextClear;
        pCloud = nextCloud;
        previousCloud = fraction;
        previousZ = z;
    }

    return Math.max(0, Math.min(1, 1 - (pClear + pCloud))) * 100;
};
