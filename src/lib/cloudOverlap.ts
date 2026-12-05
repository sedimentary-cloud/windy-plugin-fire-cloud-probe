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

/**
 * Effective cloud extinction from temperature, per km of cloud path.
 *
 * This is deliberately a bulk approximation until LWP/IWP and effective
 * radius are available. Liquid clouds are much more opaque per unit path than
 * cold ice clouds; the mixed-phase range is a linear liquid fraction.
 */
export const CLOUD_LIQUID_EXTINCTION_PER_KM = 15;
export const CLOUD_ICE_EXTINCTION_PER_KM = 1.5;
export const CLOUD_WARM_C = 0;
export const CLOUD_COLD_C = -38;

export const cloudLiquidFraction = (tC: number | null): number => {
    if (tC === null || !Number.isFinite(tC)) return 0.5;
    return clamp01((tC - CLOUD_COLD_C) / (CLOUD_WARM_C - CLOUD_COLD_C));
};

export const cloudExtinctionPerKm = (tC: number | null): number =>
    CLOUD_ICE_EXTINCTION_PER_KM +
    (CLOUD_LIQUID_EXTINCTION_PER_KM - CLOUD_ICE_EXTINCTION_PER_KM) *
        cloudLiquidFraction(tC);

/** Transmission through a cloud segment of length dsKm. */
export const cloudPhaseTransmission = (tC: number | null, dsKm: number): number =>
    Math.exp(-cloudExtinctionPerKm(tC) * Math.max(0, dsKm));
