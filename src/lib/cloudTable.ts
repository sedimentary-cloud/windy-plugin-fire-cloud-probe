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
    lowZ: number; // m AGL
    highZ: number; // m AGL
    thickness: number; // m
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
    /** Major crystal types, ordered bottom -> top, no thin-layer removal. */
    habits: IceHabitSegment[];
}

const HABIT_ORDER: HabitBroad[] = ['plate', 'column', 'prism', 'equant', 'liquid', 'uncertain'];

/**
 * Major habit under the explicit assumption that cloud interiors are at
 * least ice-saturated. This avoids the cloud-probe "uncertain / sublimating"
 * branch for dry grid cells.
 */
export const majorIceHabit = (tC: number): HabitBroad => {
    const groups = habitSet(tC, 0).groups
        .filter(group => group.broad !== 'uncertain')
        .sort(
            (a, b) =>
                b.schemes.length - a.schemes.length ||
                HABIT_ORDER.indexOf(a.broad) - HABIT_ORDER.indexOf(b.broad),
        );
    return groups[0]?.broad ?? 'uncertain';
};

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
    const samples: Array<{ z: number; habit: HabitBroad }> = [];
    for (let i = 0; i <= count; i++) {
        const z = lowZ + (thickness * i) / count;
        samples.push({ z, habit: majorIceHabit(tempAtZ(levels, z + elevation)) });
    }

    const segments: IceHabitSegment[] = [];
    let start = 0;
    for (let i = 1; i <= samples.length; i++) {
        const end = i === samples.length;
        if (!end && samples[i].habit === samples[start].habit) continue;
        const low = start === 0 ? lowZ : (samples[start - 1].z + samples[start].z) / 2;
        const high =
            i === samples.length ? highZ : (samples[i - 1].z + samples[i].z) / 2;
        segments.push({
            broad: samples[start].habit,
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
        return {
            index,
            baseZ,
            topZ,
            thickness: topZ - baseZ,
            maxCloud: band.peakCloud,
            genus: genus.genus,
            confidence: genus.confidence,
            unstableFraction: unstableFraction(point.levels, band.lowZ, band.highZ),
            habits: iceHabitSegments(
                point.levels,
                point.elevation,
                baseZ,
                topZ,
            ),
        };
    });
};
