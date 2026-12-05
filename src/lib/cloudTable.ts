import { detectCloudBands } from './cloudBands';
import { stabilityMarginKPerKm } from './stability';
import { CLOUD_TREE } from './cloudTree';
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

export interface CloudTableRow {
    index: number;
    baseZ: number; // m AGL
    topZ: number; // m AGL
    thickness: number; // m
    maxCloud: number; // %
    genus: string;
    confidence: number; // %
    unstableFraction: number | null; // 0..1
}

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
        };
    });
};
