/**
 * Rough single-scattering sky model with a cheap multiple-scattering boost.
 *
 * The vertical column is split into Rayleigh and aerosol layers. Sunlight at
 * each height is attenuated by the slant optical depth above that height; the
 * local scattered light is then attenuated on its way down to the ground.
 *
 * Multiple scattering is approximated with a geometric-series boost based on
 * the total vertical optical depth and single-scattering albedo. This is a
 * game-style approximation, not a full radiative-transfer solve.
 */

import {
    SOLAR_SPECTRUM,
    WAVELENGTHS,
    type AerosolOptions,
} from './fireCloud';
import { ozoneChappuisTau } from './ozone';

const H_RAYLEIGH = 8500; // m
const TAU_RAYLEIGH_550 = 0.1;
const RAYLEIGH_EXP = 4.08;
const AEROSOL_EXP = 1.2;
const AEROSOL_SSA = 0.93;
const Z_MAX = 60_000;
const DZ = 250;
const SKY_GAIN = 2.2;

const rayleighTau = (lambda: number): number =>
    TAU_RAYLEIGH_550 * Math.pow(lambda / 550, -RAYLEIGH_EXP);

const aerosolTau = (lambda: number, aod550: number): number =>
    Math.max(0, aod550) * Math.pow(lambda / 550, -AEROSOL_EXP);

/** Clear-sky direct solar spectrum after Rayleigh + aerosol extinction. */
export const transmittedSolarSpectrum = (
    solarElevation: number,
    aerosol: AerosolOptions,
): number[] => {
    const mu = Math.max(0.05, Math.sin((Math.max(0, solarElevation) * Math.PI) / 180));
    // Continue reddening below the horizon: this is a display-level extension
    // of the clear-sky sun, not a direct-sun visibility claim.
    const belowHorizon = Math.max(0, -solarElevation);
    const airmass = (1 / mu) * (1 + belowHorizon * 1.5);
    return WAVELENGTHS.map((lambda, i) => {
        const tau = rayleighTau(lambda) + aerosolTau(lambda, aerosol.aod550);
        return SOLAR_SPECTRUM[i] * Math.exp(-airmass * tau);
    });
};

export interface SkySpectrum {
    spectrum: number[];
    single: number[];
    multipleFactor: number;
    sunAirmass: number;
}

export const buildSkySpectrum = (
    solarElevation: number,
    aerosol: AerosolOptions,
): SkySpectrum => {
    const elevation = Math.max(0, solarElevation);
    // Below the horizon the direct sun is gone; keep only a rapidly fading
    // twilight sky rather than a full sunset sky for every negative angle.
    const twilight = solarElevation < 0 ? Math.exp(solarElevation / 3) : 1;
    const mu = Math.max(0.03, Math.sin((elevation * Math.PI) / 180));
    const sunAirmass = 1 / mu;
    const hAerosol = Math.max(100, aerosol.scaleHeightM);
    const aod = Math.max(0, aerosol.aod550);
    const single: number[] = [];
    let multipleFactor = 1;

    for (let wi = 0; wi < WAVELENGTHS.length; wi++) {
        const lambda = WAVELENGTHS[wi];
        const tauR = rayleighTau(lambda);
        const tauA = aerosolTau(lambda, aod);
        const tauTotal = tauR + tauA;
        // Geometric-series multiple-scattering boost. It rises with optical
        // depth, but is capped to keep the palette stable.
        const scattered = 1 - Math.exp(-tauTotal * sunAirmass * 0.5);
        const ssa =
            tauTotal > 1e-9
                ? (tauR + AEROSOL_SSA * tauA) / tauTotal
                : 1;
        const ms = Math.min(
            2.4,
            1 + 0.55 * ssa * scattered + 0.18 * Math.pow(ssa * scattered, 2),
        );
        multipleFactor = Math.max(multipleFactor, ms);

        let L = 0;
        for (let z = 0; z <= Z_MAX; z += DZ) {
            const rhoR = Math.exp(-z / H_RAYLEIGH);
            const rhoA = Math.exp(-z / hAerosol);
            // Optical depth above z along the slant sun path.
            const sunTau =
                sunAirmass * (tauR * rhoR + tauA * rhoA) +
                ozoneChappuisTau(lambda);
            const sunlight = SOLAR_SPECTRUM[wi] * Math.exp(-sunTau);
            // Vertical optical depth below z (source -> observer).
            const belowTau = tauR * (1 - rhoR) + tauA * (1 - rhoA);
            const transmittance = Math.exp(-belowTau);
            // Scattering coefficients per metre.
            const betaR = (tauR * rhoR) / H_RAYLEIGH;
            const betaA = (tauA * rhoA * AEROSOL_SSA) / hAerosol;
            L += (betaR + betaA) * sunlight * transmittance * DZ;
        }
        single.push(L * SKY_GAIN * twilight);
    }

    const spectrum = single.map(v => v * multipleFactor);
    return { spectrum, single, multipleFactor, sunAirmass };
};
