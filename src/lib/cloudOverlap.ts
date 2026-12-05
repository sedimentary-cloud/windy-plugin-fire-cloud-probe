/**
 * Opaque-cloud overlap geometry.
 *
 * Cloud fraction is a dimensionless fill fraction, not an extinction
 * coefficient. This module turns two neighbouring cloud fractions and their
 * separation into a clear -> cloud transition probability using an
 * exponential-random overlap assumption, then converts that survival
 * probability into an effective optical-depth increment.
 */

export interface CloudOverlapOptions {
    /** Horizontal overlap decorrelation length, km. */
    lhKm: number;
    /** Vertical overlap decorrelation length, km. */
    lvKm: number;
}

export const DEFAULT_CLOUD_OVERLAP: CloudOverlapOptions = {
    lhKm: 20,
    lvKm: 2,
};

export const CLOUD_OVERLAP_LIMITS = {
    lh: { min: 1, max: 200, step: 1 },
    lv: { min: 0.5, max: 20, step: 0.5 },
} as const;

export interface CloudTransition {
    /** Correlation between the two samples after anisotropic scaling. */
    alpha: number;
    /** P(cloud at next AND cloud at previous). */
    p11: number;
    /** P(cloud at next | clear at previous). */
    a: number;
    /** P(clear at next | cloud at previous). */
    b: number;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export const resolveCloudOverlapOptions = (
    lhKm: number,
    lvKm: number,
): CloudOverlapOptions => ({
    lhKm: Math.min(
        CLOUD_OVERLAP_LIMITS.lh.max,
        Math.max(
            CLOUD_OVERLAP_LIMITS.lh.min,
            Number.isFinite(lhKm) ? lhKm : DEFAULT_CLOUD_OVERLAP.lhKm,
        ),
    ),
    lvKm: Math.min(
        CLOUD_OVERLAP_LIMITS.lv.max,
        Math.max(
            CLOUD_OVERLAP_LIMITS.lv.min,
            Number.isFinite(lvKm) ? lvKm : DEFAULT_CLOUD_OVERLAP.lvKm,
        ),
    ),
});

/**
 * Pairwise exponential-random overlap between two samples.
 *
 * alpha = 1 -> maximum overlap; alpha = 0 -> random overlap.
 * The anisotropic distance uses horizontal/vertical separations directly, so
 * a low-sun ray is controlled mostly by Lh and a vertical ray by Lv.
 */
export const cloudClearTransition = (
    previousFraction: number,
    nextFraction: number,
    dxKm: number,
    dzM: number,
    options: CloudOverlapOptions,
): CloudTransition => {
    const c0 = clamp01(previousFraction);
    const c1 = clamp01(nextFraction);
    const lh = Math.max(0.1, options.lhKm);
    const lv = Math.max(0.1, options.lvKm);
    const alpha = Math.exp(-(Math.abs(dxKm) / lh + Math.abs(dzM) / 1000 / lv));

    const p11 = c0 * c1 + alpha * (Math.min(c0, c1) - c0 * c1);
    // If the previous point is certainly cloudy, a clear state does not exist;
    // the path is already blocked.
    const a = c0 >= 1 - 1e-9 ? 1 : clamp01((c1 - p11) / (1 - c0));
    const b = c0 <= 1e-9 ? 0 : clamp01((c0 - p11) / c0);
    return { alpha, p11, a, b };
};

export interface CloudOverlapPoint {
    /** Temperature, °C. */
    tempC: number;
    /** Horizontal decorrelation length at this temperature, km. */
    lhKm: number;
    /** Vertical decorrelation length at this temperature, km. */
    lvKm: number;
}

/**
 * Defaults are flat: the current 20 / 2 km behaviour is preserved until the
 * user edits the table. Interpolation is piecewise-linear in temperature.
 */
export const DEFAULT_CLOUD_OVERLAP_POINTS: readonly CloudOverlapPoint[] = [
    { tempC: -80, lhKm: 80, lvKm: 2 },
    { tempC: -59, lhKm: 40, lvKm: 2 },
    { tempC: -38, lhKm: 20, lvKm: 2 },
    { tempC: 0, lhKm: 20, lvKm: 2 },
    { tempC: 10, lhKm: 10, lvKm: 2 },
];

const cloneOverlapPoints = (
    points: readonly CloudOverlapPoint[],
): CloudOverlapPoint[] => points.map(point => ({ ...point }));

/** Clamp, sort and de-duplicate user-editable overlap points. */
export const resolveCloudOverlapPoints = (
    points: readonly CloudOverlapPoint[] | null | undefined,
): CloudOverlapPoint[] => {
    const source =
        points && points.length > 0 ? points : DEFAULT_CLOUD_OVERLAP_POINTS;
    const byTemp = new Map<number, CloudOverlapPoint>();
    for (const point of source) {
        if (
            !Number.isFinite(point.tempC) ||
            !Number.isFinite(point.lhKm) ||
            !Number.isFinite(point.lvKm)
        ) {
            continue;
        }
        const tempC = Math.min(
            CLOUD_PHASE_LIMITS.tempC.max,
            Math.max(CLOUD_PHASE_LIMITS.tempC.min, point.tempC),
        );
        const lhKm = Math.min(
            CLOUD_OVERLAP_LIMITS.lh.max,
            Math.max(CLOUD_OVERLAP_LIMITS.lh.min, point.lhKm),
        );
        const lvKm = Math.min(
            CLOUD_OVERLAP_LIMITS.lv.max,
            Math.max(CLOUD_OVERLAP_LIMITS.lv.min, point.lvKm),
        );
        byTemp.set(tempC, { tempC, lhKm, lvKm });
    }
    if (byTemp.size === 0) return cloneOverlapPoints(DEFAULT_CLOUD_OVERLAP_POINTS);
    return [...byTemp.values()].sort((a, b) => a.tempC - b.tempC);
};

/**
 * Piecewise-linear Lh/Lv at a local temperature. `points` must be resolved
 * (use `resolveCloudOverlapPoints`) to keep the ray loop cheap.
 */
export const cloudOverlapAt = (
    points: readonly CloudOverlapPoint[],
    tC: number | null,
): CloudOverlapOptions => {
    if (points.length === 0) return DEFAULT_CLOUD_OVERLAP;
    const tempC =
        tC === null || !Number.isFinite(tC) ? CLOUD_MISSING_TEMP_C : tC;
    if (tempC <= points[0].tempC) {
        return { lhKm: points[0].lhKm, lvKm: points[0].lvKm };
    }
    const last = points[points.length - 1];
    if (tempC >= last.tempC) return { lhKm: last.lhKm, lvKm: last.lvKm };
    for (let i = 0; i < points.length - 1; i++) {
        const lo = points[i];
        const hi = points[i + 1];
        if (tempC <= hi.tempC) {
            const span = hi.tempC - lo.tempC;
            if (span <= 0) return { lhKm: hi.lhKm, lvKm: hi.lvKm };
            const f = (tempC - lo.tempC) / span;
            return {
                lhKm: lo.lhKm + f * (hi.lhKm - lo.lhKm),
                lvKm: lo.lvKm + f * (hi.lvKm - lo.lvKm),
            };
        }
    }
    return { lhKm: last.lhKm, lvKm: last.lvKm };
};

export interface CloudPhasePoint {
    /** Temperature, °C. */
    tempC: number;
    /** Effective extinction per km of cloud path, km⁻¹. */
    extinctionPerKm: number;
}

export const CLOUD_LIQUID_EXTINCTION_PER_KM = 15;
export const CLOUD_ICE_EXTINCTION_PER_KM = 1;

/**
 * Default bulk phase curve. The cold tail is deliberately very transparent:
 * deep cirrus can remain visible even at 100 % cloud fraction.
 */
export const DEFAULT_CLOUD_PHASE_POINTS: readonly CloudPhasePoint[] = [
    { tempC: -80, extinctionPerKm: 0.01 },
    { tempC: -60, extinctionPerKm: 0.1 },
    { tempC: -55, extinctionPerKm: 0.2 },
    { tempC: -38, extinctionPerKm: CLOUD_ICE_EXTINCTION_PER_KM },
    { tempC: 0, extinctionPerKm: CLOUD_LIQUID_EXTINCTION_PER_KM },
    { tempC: 10, extinctionPerKm: CLOUD_LIQUID_EXTINCTION_PER_KM },
];

export const CLOUD_PHASE_LIMITS = {
    tempC: { min: -100, max: 20 },
    extinctionPerKm: { min: 0, max: 50 },
} as const;

/** Temperature used when a sampled point has no temperature. */
export const CLOUD_MISSING_TEMP_C = -19;

const clonePhasePoints = (
    points: readonly CloudPhasePoint[],
): CloudPhasePoint[] => points.map(point => ({ ...point }));

/**
 * Clamp, sort and de-duplicate user-editable phase points. Duplicate
 * temperatures keep the last value.
 */
export const resolveCloudPhasePoints = (
    points: readonly CloudPhasePoint[] | null | undefined,
): CloudPhasePoint[] => {
    const source = points && points.length > 0 ? points : DEFAULT_CLOUD_PHASE_POINTS;
    const byTemp = new Map<number, number>();
    for (const point of source) {
        if (!Number.isFinite(point.tempC) || !Number.isFinite(point.extinctionPerKm)) {
            continue;
        }
        const tempC = Math.min(
            CLOUD_PHASE_LIMITS.tempC.max,
            Math.max(CLOUD_PHASE_LIMITS.tempC.min, point.tempC),
        );
        const extinctionPerKm = Math.min(
            CLOUD_PHASE_LIMITS.extinctionPerKm.max,
            Math.max(CLOUD_PHASE_LIMITS.extinctionPerKm.min, point.extinctionPerKm),
        );
        byTemp.set(tempC, extinctionPerKm);
    }
    if (byTemp.size === 0) return clonePhasePoints(DEFAULT_CLOUD_PHASE_POINTS);
    return [...byTemp.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([tempC, extinctionPerKm]) => ({ tempC, extinctionPerKm }));
};

/**
 * Piecewise-linear effective extinction. `points` must be resolved/sorted
 * (use `resolveCloudPhasePoints`) to keep the per-segment ray loop cheap.
 */
export const cloudExtinctionPerKm = (
    points: readonly CloudPhasePoint[],
    tC: number | null,
): number => {
    if (points.length === 0) return 0;
    const tempC =
        tC === null || !Number.isFinite(tC) ? CLOUD_MISSING_TEMP_C : tC;
    if (tempC <= points[0].tempC) return points[0].extinctionPerKm;
    const last = points[points.length - 1];
    if (tempC >= last.tempC) return last.extinctionPerKm;
    for (let i = 0; i < points.length - 1; i++) {
        const lo = points[i];
        const hi = points[i + 1];
        if (tempC <= hi.tempC) {
            const span = hi.tempC - lo.tempC;
            if (span <= 0) return hi.extinctionPerKm;
            const f = (tempC - lo.tempC) / span;
            return lo.extinctionPerKm + f * (hi.extinctionPerKm - lo.extinctionPerKm);
        }
    }
    return last.extinctionPerKm;
};

/** Transmission through a cloud segment of length dsKm. */
export const cloudPhaseTransmission = (
    points: readonly CloudPhasePoint[],
    tC: number | null,
    dsKm: number,
): number => Math.exp(-cloudExtinctionPerKm(points, tC) * Math.max(0, dsKm));
