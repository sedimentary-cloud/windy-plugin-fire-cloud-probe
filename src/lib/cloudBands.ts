import type { CloudBand, Level } from './crossSection';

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

const interpolateCloud = (levels: Level[], z: number): number | null => {
    const valid = levels.filter(l => Number.isFinite(l.cloud)).sort((a, b) => a.z - b.z);
    if (valid.length === 0) return null;
    if (z <= valid[0].z) return valid[0].cloud;
    const last = valid[valid.length - 1];
    if (z >= last.z) return last.cloud;
    for (let i = 0; i < valid.length - 1; i++) {
        const a = valid[i];
        const b = valid[i + 1];
        if (z >= a.z && z <= b.z) {
            if (a.z === b.z) return a.cloud;
            const f = (z - a.z) / (b.z - a.z);
            return a.cloud + (b.cloud - a.cloud) * f;
        }
    }
    return last.cloud;
};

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
