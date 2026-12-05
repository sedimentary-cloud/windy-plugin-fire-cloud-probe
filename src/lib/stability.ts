import type { Level } from './crossSection';

const esw = (tC: number): number => 6.112 * Math.exp((17.67 * tC) / (tC + 243.5));

/** Standard pseudoadiabatic moist lapse rate in K/m. */
export const moistLapseRateKPerM = (tC: number, pHpa: number): number => {
    const tK = tC + 273.15;
    const es = esw(tC);
    const rs = (0.622 * es) / Math.max(1, pHpa - es);
    const lv = 2.501e6 - 2370 * tC;
    const rd = 287.04;
    const cpd = 1004;
    const g = 9.80665;
    return (g * (1 + (lv * rs) / (rd * tK))) / (cpd + (lv * lv * rs * 0.622) / (rd * tK * tK));
};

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
