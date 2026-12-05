import { detectCloudBands } from './cloudBands';
import { stabilityMarginKPerKm } from './stability';
import { CLOUD_TREE } from './cloudTree';
import { habitSet, type HabitBroad } from './habit';
import type { CrossSection, CrossPoint, Level } from './crossSection';

interface TreeNode {
    leaf?: boolean;
    feature?: string;
    threshold?: number;
    left?: TreeNode;
    right?: TreeNode;
    class?: string;
    proba?: readonly number[];
    n?: number;
}

interface GenusFeatures {
    CB: number;
    THK: number;
    CBT: number;
    CTT: number;
}

export interface IceHabitSegment {
    broad: HabitBroad;
    detected: HabitBroad[];
    /** Types detected somewhere in the 0..-38 °C mixed-phase range. */
    mixedDetected: HabitBroad[];
    mixedPhase: boolean;
    lowZ: number; // m AGL
    highZ: number; // m AGL
    thickness: number; // m
}

export interface HabitTypePresence {
    broad: HabitBroad;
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
    maxCloud: number; // %
    genus: string;
    confidence: number; // %
    unstableFraction: number | null; // 0..1
    /** Major type segments, ordered bottom -> top. */
    habits: IceHabitSegment[];
    /** All detected major types in the layer, deduplicated. */
    habitTypes: HabitTypePresence[];
}

const HABIT_ORDER: HabitBroad[] = ['plate', 'column', 'prism', 'equant', 'liquid', 'uncertain'];

/** Cloud Probe's potential mixed-phase range: below freezing but above -38 °C. */
export const isMixedPhaseTemperature = (tC: number): boolean => tC < 0 && tC > -38;

/**
 * Major habit under the explicit assumption that cloud interiors are at
 * least ice-saturated. This avoids the cloud-probe "uncertain / sublimating"
 * branch for dry grid cells.
 */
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
        mixed: boolean;
    }> = [];
    for (let i = 0; i <= count; i++) {
        const z = lowZ + (thickness * i) / count;
        const t = tempAtZ(levels, z + elevation);
        const detected = iceHabitsAt(t);
        samples.push({
            z,
            habit: detected[0] ?? 'uncertain',
            detected,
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
        segments.push({
            broad: samples[start].habit,
            detected,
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

const classifyGenus = (features: GenusFeatures): { genus: string; confidence: number } => {
    let node = CLOUD_TREE.tree as unknown as TreeNode;
    while (!node.leaf) {
        const feature = node.feature as keyof GenusFeatures;
        const threshold = node.threshold ?? 0;
        node = (features[feature] <= threshold ? node.left : node.right) as TreeNode;
    }
    const genus = node.class ?? '?';
    const confidence =
        (node.proba?.[(CLOUD_TREE.classes as readonly string[]).indexOf(genus)] ?? 0) * 100;
    return { genus, confidence };
};

const tempAtZ = (levels: Level[], z: number): number => {
    const valid = levels
        .filter(l => Number.isFinite(l.t) && Number.isFinite(l.z))
        .sort((a, b) => a.z - b.z);
    if (valid.length === 0) return NaN;
    if (z <= valid[0].z) return valid[0].t;
    const last = valid[valid.length - 1];
    if (z >= last.z) return last.t;
    for (let i = 0; i < valid.length - 1; i++) {
        const a = valid[i];
        const b = valid[i + 1];
        if (z >= a.z && z <= b.z) {
            const span = b.z - a.z;
            return span > 0 ? a.t + (b.t - a.t) * ((z - a.z) / span) : a.t;
        }
    }
    return last.t;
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

/** Fixed 0 km cloud-layer summary for the fire-cloud feature. */
export const cloudTableAtOrigin = (section: CrossSection): CloudTableRow[] => {
    const point: CrossPoint | undefined = section.points.find(p => p.distanceKm <= 1);
    if (!point) return [];
    const bands = detectCloudBands(point.levels);
    return bands.map((band, index) => {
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
        // Internal Cloud Probe rule: conditionally unstable Sc becomes Cu.
        // Intentionally not surfaced as a UI tag or adjustable control.
        const effectiveGenus =
            genus.genus === 'Sc' && unstable !== null && unstable > 0.6
                ? 'Cu'
                : genus.genus;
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
                } else {
                    presence.set(broad, {
                        lowZ: segment.lowZ,
                        highZ: segment.highZ,
                        thickness: segment.thickness,
                        mixedPhase: mixed,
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
            maxCloud: band.peakCloud,
            genus: effectiveGenus,
            confidence: genus.confidence,
            unstableFraction: unstable,
            habits,
            habitTypes,
        };
    });
};
