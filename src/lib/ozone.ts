/**
 * Fixed-path ozone Chappuis estimate for a sea-level observer with the sun on
 * the horizon.
 *
 * 300 DU and sigma(600 nm) ≈ 5e-21 cm²/molecule give a vertical optical
 * depth ≈ 0.0403. Integrating a Gaussian ozone layer (22 ± 5 km) along the
 * tangent ray gives a slant/vertical ratio ≈ 12.3, hence τ600 ≈ 0.50.
 *
 * This is deliberately not scaled by solar elevation: it is a smooth,
 * order-of-magnitude absorption term, not a radiative-transfer ozone model.
 */
export const OZONE_CHAPPUIS_TAU_600 = 0.5;
export const OZONE_CHAPPUIS_CENTER_NM = 600;
export const OZONE_CHAPPUIS_SIGMA_NM = 65;

/** Smooth Chappuis-shaped optical depth at wavelength `lambdaNm`. */
export const ozoneChappuisTau = (lambdaNm: number): number =>
    OZONE_CHAPPUIS_TAU_600 *
    Math.exp(
        -0.5 *
            Math.pow(
                (lambdaNm - OZONE_CHAPPUIS_CENTER_NM) / OZONE_CHAPPUIS_SIGMA_NM,
                2,
            ),
    );
