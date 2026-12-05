/**
 * Simplified "fire-cloud palette".
 *
 * Left edge: cloud-base sunlight spectrum. Right edge: ambient sky spectrum.
 * Rows downward: increasing low-cloud/haze attenuation and gray mixing.
 * This is a display model, not another radiative-transfer solver.
 */

import {
    CITY_LIGHT_SPECTRUM,
    DEFAULT_AEROSOL,
    SOLAR_SPECTRUM,
    WAVELENGTHS,
    linearRgbToSrgb,
    rgbCss,
    rgbToHex,
    spectrumToLinearRgb,
    type AerosolOptions,
    type RGB,
} from './fireCloud';
import { buildSkySpectrum } from './skyScattering';

export const PALETTE_COLUMNS = 20;
export const PALETTE_ROWS = 5;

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
const SIGMOID_LOW = 1 / (1 + Math.exp(SIGMOID_STEEPNESS * 0.5));
const SIGMOID_SPAN = 1 - 2 * SIGMOID_LOW;
const sigmoid = (t: number): number =>
    (1 / (1 + Math.exp(-SIGMOID_STEEPNESS * (t - 0.5))) - SIGMOID_LOW) /
    SIGMOID_SPAN;

const normalizeShape = (spectrum: number[]): number[] => {
    const y = luminanceOfLinear(spectrumToLinearRgb(spectrum));
    return spectrum.map(v => (y > 0 ? Math.max(0, v) / y : 0));
};

export const luminanceOfLinear = (rgb: RGB): number =>
    0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;


/**
 * Adaptive absolute exposure:
 *  - preserve each spectrum's chromaticity;
 *  - use a shared reference luminance;
 *  - compress the luminance range with a power curve, so dim spectra stay
 *    visible without every cell becoming the same fixed brightness.
 */
export const adaptiveToneMap = (
    linear: ReturnType<typeof spectrumToLinearRgb>,
    referenceLuminance: number,
    exposureGain = 1,
    saturation = 1,
): RGB => {
    const luminance = Math.max(0, luminanceOfLinear(linear));
    if (!(luminance > 1e-12) || !(referenceLuminance > 1e-12)) {
        return { r: 0, g: 0, b: 0 };
    }
    // Requested adaptive exposure:
    //   gain spectrum -> linear RGB -> L
    //   r = sqrt(L) / L
    //   output = gained RGB * r
    // The gain is shared via referenceLuminance.
    const gain = exposureGain / referenceLuminance;
    const gained = {
        r: linear.r * gain,
        g: linear.g * gain,
        b: linear.b * gain,
    };
    const gainedLuminance = Math.max(0, luminanceOfLinear(gained));
    if (!(gainedLuminance > 1e-12)) return { r: 0, g: 0, b: 0 };
    const ratio = Math.sqrt(gainedLuminance) / gainedLuminance;
    const exposed = {
        r: gained.r * ratio,
        g: gained.g * ratio,
        b: gained.b * ratio,
    };
    if (Math.abs(saturation - 1) < 1e-9) {
        return linearRgbToSrgb(exposed, 1);
    }
    const exposedY = Math.max(0, luminanceOfLinear(exposed));
    return linearRgbToSrgb(
        {
            r: exposedY + (exposed.r - exposedY) * saturation,
            g: exposedY + (exposed.g - exposedY) * saturation,
            b: exposedY + (exposed.b - exposedY) * saturation,
        },
        1,
    );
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
    const physicalSkyY = Math.max(0, luminanceOfLinear(physicalSkyLinear));
    // Palette calibration relative to the direct solar spectrum.
    const skyY = physicalSkyY * Math.max(0, render.skyGain);
    // Keep the physically integrated sky radiance but use the calibrated
    // clear-sky chromaticity; the raw twilight spectrum turns gray/brown.
    const blueShape = normalizeShape(BLUE_SKY_SPECTRUM);
    const sky = blueShape.map(v => v * skyY);
    const sunY = Math.max(0, luminanceOfLinear(sunLinear));
    // A bounded share, not a potentially enormous sky/sun ratio.
    const skyLevel = skyY / Math.max(1e-9, sunY + skyY);
    // Use a stable solar reference instead of max(sunY, skyY). Otherwise a
    // black/dim selected GLOW spectrum makes the sky self-normalize to the
    // same blue for every time block.
    const solarReference = Math.max(
        1e-9,
        luminanceOfLinear(spectrumToLinearRgb(SOLAR_SPECTRUM)),
    );
    const referenceLuminance = Math.max(solarReference, sunY);
    const sunShape = normalizeShape(sun);
    const skyShape = normalizeShape(sky);
    const cells: PaletteCell[] = [];

    for (let row = 0; row < PALETTE_ROWS; row++) {
        const haze = row / (PALETTE_ROWS - 1);
        for (let column = 0; column < PALETTE_COLUMNS; column++) {
            const linearMix = column / (PALETTE_COLUMNS - 1);
            const mixFraction = sigmoid(linearMix);
            // Mix normalized spectral shapes so 50/50 is a genuine color
            // mixture, not a sun-dominated white. The absolute brightness is
            // carried separately by the weighted linear luminance.
            const shape = mix(sunShape, skyShape, mixFraction);
            const shapeLuminance = Math.max(
                1e-9,
                luminanceOfLinear(spectrumToLinearRgb(shape)),
            );
            const mixedLuminance =
                (1 - mixFraction) * sunY + mixFraction * skyY;
            const baseSpectrum = shape.map(
                v => (v * mixedLuminance) / shapeLuminance,
            );
            const baseLinear = spectrumToLinearRgb(baseSpectrum);
            const baseY = Math.max(0, luminanceOfLinear(baseLinear));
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
                luminanceOfLinear(spectrumToLinearRgb(flatSpectrum)),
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

export const DEFAULT_SUN_SPECTRUM = SOLAR_SPECTRUM;
