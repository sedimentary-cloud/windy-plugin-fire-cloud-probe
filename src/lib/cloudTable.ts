import { detectCloudBands, verticalCloudCover } from './cloudBands';
import { stabilityMarginKPerKm } from './stability';
import { HABIT_ORDER, habitSet, type HabitBroad } from './habit';
import { valueAtZ } from './vertical';
import { classifyGenus } from '@sedimentary-cloud/cloud-genus';
import type { CrossSection, CrossPoint, Level } from './crossSection';
import {
    DEFAULT_CLOUD_OVERLAP_POINTS,
    DEFAULT_CLOUD_PHASE_POINTS,
    type CloudOverlapPoint,
    type CloudPhasePoint,
} from './cloudOverlap';

const tempAtZ = (levels: Level[], z: number): number => {
    const withHeight = levels.filter(l => Number.isFinite(l.z));
    return valueAtZ(withHeight, z, 't') ?? NaN;
};

const unstableFraction = (levels: Level[], lowZ: number, highZ: number): number | null => {
    let total = 0;
    let unstable = 0;
    for (let z = lowZ; z < highZ; z += 100) {
        const margin = stabilityMarginKPerKm(levels, z);
        if (margin === null) continue;
        total++;
        if (margin < 0) unstable++;
    }
    return total > 0 ? unstable / total : null;
};


export interface IceHabitSegment {
    broad: HabitBroad;
    detected: HabitBroad[];
    /** Scheme-level sub-types keyed by broad class. */
    subs: Partial<Record<HabitBroad, string[]>>;
    /** Types detected somewhere in the 0..-38 °C mixed-phase range. */
    mixedDetected: HabitBroad[];
    mixedPhase: boolean;
    lowZ: number; // m AGL
    highZ: number; // m AGL
    thickness: number; // m
}

export interface HabitTypePresence {
    broad: HabitBroad;
    /** Scheme-level sub-types aggregated over this layer. */
    subs: string[];
    lowZ: number;
    highZ: number;
    /** Summed thickness in which this type was detected. */
    thickness: number;
    /** True if this type was detected in the 0..-38 °C mixed-phase range. */
    mixedPhase: boolean;
}

export interface CloudTableRow {
    index: number;
    baseZ: number; // m AGL
    topZ: number; // m AGL
    thickness: number; // m
    cloudCover: number; // %
    /** Temperature at the detected cloud base, °C (NaN when unavailable). */
    baseTempC: number;
    /** Temperature at the detected cloud top, °C (NaN when unavailable). */
    topTempC: number;
    genus: string;
    confidence: number; // %
    unstableFraction: number | null; // 0..1
    /** Major type segments, ordered bottom -> top. */
    habits: IceHabitSegment[];
    /** All detected major types in the layer, deduplicated. */
    habitTypes: HabitTypePresence[];
}


/** Cloud Probe's potential mixed-phase range: below freezing but above -38 °C. */
export const isMixedPhaseTemperature = (tC: number): boolean => tC < 0 && tC > -38;

export const iceHabitsAt = (tC: number): HabitBroad[] =>
    habitSet(tC, 0).groups
        .filter(group => group.broad !== 'uncertain')
        .sort(
            (a, b) =>
                b.schemes.length - a.schemes.length ||
                HABIT_ORDER.indexOf(a.broad) - HABIT_ORDER.indexOf(b.broad),
        )
        .map(group => group.broad);

export const majorIceHabit = (tC: number): HabitBroad =>
    iceHabitsAt(tC)[0] ?? 'uncertain';

const iceHabitSegments = (
    levels: Level[],
    elevation: number,
    lowZ: number,
    highZ: number,
): IceHabitSegment[] => {
    const thickness = Math.max(0, highZ - lowZ);
    if (thickness <= 0) return [];
    // 100 m is only the sampling step; segments are not discarded for being
    // thinner than this, and the first/last are clipped to the cloud edges.
    const count = Math.max(1, Math.ceil(thickness / 100));
    const samples: Array<{
        z: number;
        habit: HabitBroad;
        detected: HabitBroad[];
        subs: Partial<Record<HabitBroad, string[]>>;
        mixed: boolean;
    }> = [];
    for (let i = 0; i <= count; i++) {
        const z = lowZ + (thickness * i) / count;
        const t = tempAtZ(levels, z + elevation);
        const detected = iceHabitsAt(t);
        const subs: Partial<Record<HabitBroad, string[]>> = {};
        for (const group of habitSet(t, 0).groups) {
            const details = group.subs.filter(sub => sub !== group.broad);
            if (details.length > 0) subs[group.broad] = details;
        }
        samples.push({
            z,
            habit: detected[0] ?? 'uncertain',
            detected,
            subs,
            mixed: isMixedPhaseTemperature(t),
        });
    }

    const segments: IceHabitSegment[] = [];
    let start = 0;
    for (let i = 1; i <= samples.length; i++) {
        const end = i === samples.length;
        if (!end && samples[i].habit === samples[start].habit) continue;
        const low = start === 0 ? lowZ : (samples[start - 1].z + samples[start].z) / 2;
        const high =
            i === samples.length ? highZ : (samples[i - 1].z + samples[i].z) / 2;
        const segSamples = samples.slice(start, i);
        const detected = Array.from(
            new Set(segSamples.flatMap(sample => sample.detected)),
        );
        const mixedDetected = Array.from(
            new Set(
                segSamples
                    .filter(sample => sample.mixed)
                    .flatMap(sample => sample.detected),
            ),
        );
        const subs: Partial<Record<HabitBroad, string[]>> = {};
        for (const sample of segSamples) {
            for (const broad of sample.detected) {
                const details = sample.subs[broad];
                if (!details) continue;
                const current = new Set(subs[broad] ?? []);
                for (const sub of details) current.add(sub);
                subs[broad] = Array.from(current);
            }
        }
        segments.push({
            broad: samples[start].habit,
            detected,
            subs,
            mixedDetected,
            mixedPhase: mixedDetected.length > 0,
            lowZ: low,
            highZ: high,
            thickness: Math.max(0, high - low),
        });
        start = i;
    }
    return segments;
};

/**
 * Internal cloud-genus reclassification from in-cloud instability.
 * St becomes Sc above 30 % unstable thickness, and Cu above 60 %;
 * conditionally unstable Sc also becomes Cu above 60 %.
 */
export const applyCloudGenusOverrides = (
    genus: string,
    unstableFraction: number | null,
): string => {
    if (unstableFraction === null) return genus;
    if (genus === 'St') {
        if (unstableFraction > 0.6) return 'Cu';
        if (unstableFraction > 0.3) return 'Sc';
    }
    if (genus === 'Sc' && unstableFraction > 0.6) return 'Cu';
    return genus;
};

/** Fixed 0 km cloud-layer summary for the fire-cloud feature. */
export const cloudTableAtOrigin = (
    section: CrossSection,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
): CloudTableRow[] => {
    const point: CrossPoint | undefined = section.points.find(p => p.distanceKm <= 1);
    if (!point) return [];
    const bands = point.cloudBands ?? detectCloudBands(point.levels);
    return bands.map((band, index) => {
        const cloudCover =
            verticalCloudCover(point.levels, band.lowZ, band.highZ, overlap, phase) ??
            band.peakCloud;
        const baseZ = Math.max(0, band.lowZ - point.elevation);
        const topZ = Math.max(baseZ, band.highZ - point.elevation);
        const cbt = tempAtZ(point.levels, band.lowZ);
        const ctt = tempAtZ(point.levels, band.highZ);
        const genus = classifyGenus({
            CB: baseZ,
            THK: topZ - baseZ,
            CBT: cbt,
            CTT: ctt,
        });
        const unstable = unstableFraction(point.levels, band.lowZ, band.highZ);
        // Internal reclassification; intentionally not surfaced in the docs/UI.
        const effectiveGenus = applyCloudGenusOverrides(genus.genus, unstable);
        const habits = iceHabitSegments(
            point.levels,
            point.elevation,
            baseZ,
            topZ,
        );
        const presence = new Map<
            HabitBroad,
            {
                lowZ: number;
                highZ: number;
                thickness: number;
                mixedPhase: boolean;
                subs: string[];
            }
        >();
        for (const segment of habits) {
            for (const broad of segment.detected) {
                const mixed = segment.mixedDetected.includes(broad);
                const entry = presence.get(broad);
                if (entry) {
                    entry.lowZ = Math.min(entry.lowZ, segment.lowZ);
                    entry.highZ = Math.max(entry.highZ, segment.highZ);
                    entry.thickness += segment.thickness;
                    entry.mixedPhase = entry.mixedPhase || mixed;
                    for (const sub of segment.subs[broad] ?? []) {
                        if (!entry.subs.includes(sub)) entry.subs.push(sub);
                    }
                } else {
                    presence.set(broad, {
                        lowZ: segment.lowZ,
                        highZ: segment.highZ,
                        thickness: segment.thickness,
                        mixedPhase: mixed,
                        subs: [...(segment.subs[broad] ?? [])],
                    });
                }
            }
        }
        const habitTypes = Array.from(presence.entries())
            .map(([broad, entry]) => ({ broad, ...entry }))
            .sort(
                (a, b) =>
                    b.thickness - a.thickness ||
                    HABIT_ORDER.indexOf(a.broad) - HABIT_ORDER.indexOf(b.broad),
            );
        return {
            index,
            baseZ,
            topZ,
            thickness: topZ - baseZ,
            cloudCover,
            baseTempC: cbt,
            topTempC: ctt,
            genus: effectiveGenus,
            confidence: genus.confidence,
            unstableFraction: unstable,
            habits,
            habitTypes,
        };
    });
};
