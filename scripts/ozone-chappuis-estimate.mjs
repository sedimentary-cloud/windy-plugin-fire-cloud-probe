/**
 * Order-of-magnitude ozone Chappuis estimate for a sea-level observer with
 * the sun on the horizon (geometric elevation 0°).
 *
 * Inputs are deliberately round numbers:
 *   300 DU total ozone, sigma(600 nm) ≈ 5e-21 cm²/molecule.
 * The slant/vertical ratio is integrated through a Gaussian ozone layer
 * centred at 22 km with a 5 km e-folding width.
 */
const DU = 2.687e16; // molecules / cm² per Dobson Unit
const OZONE_DU = 300;
const SIGMA_600_CM2 = 5e-21;
const EARTH_RADIUS_KM = 6371;
const OZONE_CENTER_KM = 22;
const OZONE_SIGMA_KM = 5;

const column = OZONE_DU * DU; // molecules / cm²
const verticalTau = column * SIGMA_600_CM2;

let slantRatio = 0;
const dxKm = 0.01;
for (let x = dxKm / 2; x < 3000; x += dxKm) {
    const z = Math.hypot(EARTH_RADIUS_KM, x) - EARTH_RADIUS_KM;
    const profile = Math.exp(-0.5 * ((z - OZONE_CENTER_KM) / OZONE_SIGMA_KM) ** 2);
    slantRatio += (profile * dxKm) / (Math.sqrt(2 * Math.PI) * OZONE_SIGMA_KM);
}

console.log(JSON.stringify({
    columnMoleculesPerCm2: column,
    sigma600Cm2: SIGMA_600_CM2,
    verticalTau600: verticalTau,
    tangentSlantRatio: slantRatio,
    horizonTau600: verticalTau * slantRatio,
}, null, 2));
