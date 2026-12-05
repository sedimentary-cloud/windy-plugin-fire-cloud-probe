import type { Level } from './crossSection';
import { DRY_LAPSE_RATE_K_PER_M, moistLapseRateKPerM } from './thermo';

export { moistLapseRateKPerM } from './thermo';

/**
 * Stability margin = Γ_moist − Γ_environment, in K/km.
 * Positive: more stable than moist adiabatic; ≤0: neutral/unstable.
 */
export const stabilityMarginKPerKm = (levels: Level[], z: number): number | null => {
    const valid = levels
        .filter(l => Number.isFinite(l.z) && Number.isFinite(l.t) && Number.isFinite(l.p))
        .sort((a, b) => a.z - b.z);
    if (valid.length < 2) return null;

    let i = 0;
    while (i < valid.length - 2 && z > valid[i + 1].z) i++;
    if (z <= valid[0].z) i = 0;
    if (z >= valid[valid.length - 1].z) i = valid.length - 2;

    const a = valid[i];
    const b = valid[i + 1];
    const dz = b.z - a.z;
    if (!(dz > 0)) return null;
    const env = (a.t - b.t) / dz; // K/m, positive for temperature decreasing with height
    const moist = moistLapseRateKPerM((a.t + b.t) / 2, (a.p + b.p) / 2);
    return (moist - env) * 1000;
};

/**
 * Dry stability margin = Γ_dry − Γ_environment, in K/km.
 *
 * This is the boundary-layer / aerosol version: no cloud, no latent heating.
 * Positive means the environment is steeper than dry adiabatic (stable),
 * negative means it is unstable.
 */
export const dryStabilityMarginKPerKm = (
    levels: Level[],
    z: number,
): number | null => {
    const valid = levels
        .filter(level => Number.isFinite(level.z) && Number.isFinite(level.t))
        .sort((a, b) => a.z - b.z);
    if (valid.length < 2) return null;

    let i = 0;
    while (i < valid.length - 2 && z > valid[i + 1].z) i++;
    if (z <= valid[0].z) i = 0;
    if (z >= valid[valid.length - 1].z) i = valid.length - 2;

    const a = valid[i];
    const b = valid[i + 1];
    const dz = b.z - a.z;
    if (!(dz > 0)) return null;
    const envLapse = (a.t - b.t) / dz; // K/m
    return (DRY_LAPSE_RATE_K_PER_M - envLapse) * 1000;
};

/**
 * Orange overlay for the cloud-cover background: stable (margin >= 1)
 * is transparent, neutral/unstable (<= 0) is vivid orange, linear in between.
 */
export const stabilityOverlayColor = (
    margin: number | null,
    cloudCover = 100,
): string => {
    if (margin === null || !Number.isFinite(margin)) {
        return 'rgba(255,140,40,0)';
    }
    const stable = Math.max(0, Math.min(1, margin));
    const cover = Math.max(0, Math.min(1, cloudCover / 100));
    const alpha = 0.55 * (1 - stable) * cover;
    return `rgba(255,140,40,${alpha.toFixed(3)})`;
};

export interface AerosolScaleHeightEstimate {
    /** Effective exponential scale height, km. */
    scaleHeightKm: number;
    /** Mean stability margin over the sampled layer, K/km. */
    meanMarginKPerKm: number;
    /** Number of 100 m samples that had a valid margin. */
    samples: number;
}

/**
 * Rough aerosol scale height from the lowest 3 km AGL of the 0 km sounding.
 *
 * Uses the dry stability margin (Γ_dry − Γ_environment), since this is a
 * boundary-layer/aerosol estimate and does not assume cloud. Stable
 * (mean margin >= +1 K/km) -> 1 km; neutral (0) -> 2 km; unstable
 * (<= -1 K/km) -> 3 km, linear in between. This is a bulk approximation,
 * not a retrieved aerosol profile.
 */
export const aerosolScaleHeightFromSounding = (
    levels: Level[],
    groundZ: number,
    maxHeightM = 3000,
    stepM = 100,
): AerosolScaleHeightEstimate | null => {
    if (!Number.isFinite(groundZ)) return null;
    const valid = levels
        .filter(level => Number.isFinite(level.z) && Number.isFinite(level.t) && Number.isFinite(level.p))
        .sort((a, b) => a.z - b.z);
    if (valid.length < 2) return null;
    const topZ = Math.min(groundZ + maxHeightM, valid[valid.length - 1].z);
    if (topZ <= groundZ + stepM) return null;

    let sum = 0;
    let samples = 0;
    for (let z = groundZ; z <= topZ + 1e-6; z += stepM) {
        const margin = dryStabilityMarginKPerKm(valid, z);
        if (margin === null || !Number.isFinite(margin)) continue;
        sum += margin;
        samples++;
    }
    if (samples < 3) return null;

    const meanMarginKPerKm = sum / samples;
    // -1 K/km -> unstable (3 km), 0 -> neutral (2 km), +1 -> stable (1 km).
    const stableFraction = Math.max(0, Math.min(1, (meanMarginKPerKm + 1) / 2));
    const scaleHeightKm = 3 - 2 * stableFraction;
    return { scaleHeightKm, meanMarginKPerKm, samples };
};
