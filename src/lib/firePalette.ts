/**
 * Simplified "fire-cloud palette".
 *
 * Left edge: cloud-base sunlight spectrum. Right edge: ambient sky spectrum.
 * Rows downward: increasing low-cloud/haze attenuation and gray mixing.
 * This is a display model, not another radiative-transfer solver.
 */

import {
    adaptiveToneMap,
    luminanceOfLinearRgb,
    rgbCss,
    rgbToHex,
    type RGB,
} from './color';
import {
    CITY_LIGHT_SPECTRUM,
    DEFAULT_AEROSOL,
    SOLAR_SPECTRUM,
    WAVELENGTHS,
    spectrumToLinearRgb,
    type AerosolOptions,
} from './fireCloud';
import { buildSkySpectrum } from './skyScattering';

export const PALETTE_COLUMNS = 20;
export const PALETTE_ROWS = 10;

export interface PaletteRenderOptions {
    exposureGain: number;
    skyGain: number;
    hazeDesaturation: number;
    hazeDim: number;
    cityWeight: number;
    saturation: number;
}

export const DEFAULT_PALETTE_RENDER: PaletteRenderOptions = {
    exposureGain: 3.5,
    skyGain: 0.12,
    hazeDesaturation: 0.78,
    hazeDim: 0.55,
    cityWeight: 0.004,
    saturation: 1,
};
// Calibrated blue-sky chromaticity. The physical sky model supplies radiance;
// this shape supplies the recognizable clear-sky hue (linear rise to blue).
const BLUE_SKY_SPECTRUM = WAVELENGTHS.map(lambda => Math.pow((700 - lambda) / 300, 2));

export interface PaletteCell {
    column: number;
    row: number;
    skyMix: number;
    haze: number;
    rgb: RGB;
    hex: string;
    css: string;
    /** Spectrum before the neutral-gray haze desaturation. */
    spectrum: number[];
}

export interface FirePalette {
    columns: number;
    rows: number;
    skyLevel: number;
    cells: PaletteCell[];
}

// Empirically the most convincing blue sky is not a Rayleigh-scattered
// residual: it is a smooth spectrum whose intensity rises linearly toward
// the blue end.

const mix = (a: number[], b: number[], f: number): number[] =>
    a.map((v, i) => v * (1 - f) + b[i] * f);

/** Logistic S-curve: slow at both ends, steeper through the middle. */
const SIGMOID_STEEPNESS = 8;
// Shift the midpoint toward the pure-sun end so the sky side owns more
// columns, while keeping the two ends exactly 0 and 1.
const SIGMOID_CENTER = 0.3;
const rawSigmoid = (t: number): number =>
    1 / (1 + Math.exp(-SIGMOID_STEEPNESS * (t - SIGMOID_CENTER)));
const SIGMOID_LOW = rawSigmoid(0);
const SIGMOID_HIGH = rawSigmoid(1);
const SIGMOID_SPAN = SIGMOID_HIGH - SIGMOID_LOW;
const sigmoid = (t: number): number =>
    (rawSigmoid(t) - SIGMOID_LOW) / SIGMOID_SPAN;

const normalizeShape = (spectrum: number[]): number[] => {
    const y = luminanceOfLinearRgb(spectrumToLinearRgb(spectrum));
    return spectrum.map(v => (y > 0 ? Math.max(0, v) / y : 0));
};

export const buildFirePalette = (
    sunSpectrum: number[],
    solarElevation = 45,
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    render: PaletteRenderOptions = DEFAULT_PALETTE_RENDER,
): FirePalette => {
    // Directly use the supplied spectrum, including a genuinely black one.
    const sun = sunSpectrum.map(v => Math.max(0, v));
    const skyResult = buildSkySpectrum(solarElevation, aerosol);
    const physicalSky = skyResult.spectrum;
    const physicalSkyLinear = spectrumToLinearRgb(physicalSky);
    const sunLinear = spectrumToLinearRgb(sun);
    const physicalSkyY = Math.max(0, luminanceOfLinearRgb(physicalSkyLinear));
    // Palette calibration relative to the direct solar spectrum.
    const skyY = physicalSkyY * Math.max(0, render.skyGain);
    // Keep the physically integrated sky radiance but use the calibrated
    // clear-sky chromaticity; the raw twilight spectrum turns gray/brown.
    const blueShape = normalizeShape(BLUE_SKY_SPECTRUM);
    const sky = blueShape.map(v => v * skyY);
    const sunY = Math.max(0, luminanceOfLinearRgb(sunLinear));
    // A bounded share, not a potentially enormous sky/sun ratio.
    const skyLevel = skyY / Math.max(1e-9, sunY + skyY);
    // Use a stable solar reference instead of max(sunY, skyY). Otherwise a
    // black/dim selected GLOW spectrum makes the sky self-normalize to the
    // same blue for every time block.
    const solarReference = Math.max(
        1e-9,
        luminanceOfLinearRgb(spectrumToLinearRgb(SOLAR_SPECTRUM)),
    );
    const referenceLuminance = Math.max(solarReference, sunY);
    const cells: PaletteCell[] = [];

    for (let row = 0; row < PALETTE_ROWS; row++) {
        const haze = row / (PALETTE_ROWS - 1);
        for (let column = 0; column < PALETTE_COLUMNS; column++) {
            const linearMix = column / (PALETTE_COLUMNS - 1);
            const mixFraction = sigmoid(linearMix);
            // Directly weight the two absolute spectra. Normalizing each
            // shape by luminance and restoring the mixed luminance is
            // mathematically equivalent, so keep the simple form.
            const baseSpectrum = mix(sun, sky, mixFraction);
            const baseLinear = spectrumToLinearRgb(baseSpectrum);
            const baseY = Math.max(0, luminanceOfLinearRgb(baseLinear));
            // Haze is represented spectrally as a flat-gray component at the
            // same luminance, then attenuated; every cell's final spectrum is
            // therefore passed through adaptive tone mapping.
            const grayWeight =
                Math.max(0, Math.min(1, render.hazeDesaturation)) * haze;
            const dim = 1 - Math.max(0, Math.min(1, render.hazeDim)) * haze;
            const cityWeight = Math.max(0, render.cityWeight) * haze;
            const flatSpectrum = WAVELENGTHS.map(() => 1);
            const flatY = Math.max(
                1e-12,
                luminanceOfLinearRgb(spectrumToLinearRgb(flatSpectrum)),
            );
            const grayAmplitude = baseY / flatY;
            const spectrum = baseSpectrum.map(
                (v, i) =>
                    v * (1 - grayWeight) * dim +
                    flatSpectrum[i] * grayAmplitude * grayWeight * dim +
                    CITY_LIGHT_SPECTRUM[i] * cityWeight,
            );
            const linear = spectrumToLinearRgb(spectrum);
            const rgb = adaptiveToneMap(
                linear,
                referenceLuminance,
                Math.max(0, render.exposureGain),
                Math.max(0, render.saturation),
            );
            cells.push({
                column,
                row,
                skyMix: mixFraction,
                haze,
                rgb,
                hex: rgbToHex(rgb),
                css: rgbCss(rgb),
                spectrum,
            });
        }
    }

    return { columns: PALETTE_COLUMNS, rows: PALETTE_ROWS, skyLevel, cells };
};
