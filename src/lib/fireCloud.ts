/**
 * Simplified fire-cloud ("火烧云") spectral ray tracer.
 *
 * Independent of the general cross-section/UI code. It traces a family of
 * parabolic rays from each 0 km cloud base through the cross-section field,
 * accumulates wavelength-dependent Rayleigh + cloud optical depth, applies
 * terrain occlusion, and converts the surviving spectrum with CIE XYZ -> sRGB.
 *
 * This is deliberately a qualitative model, not radiative transfer.
 */

import {
    adaptiveToneMap,
    linearRgbToSrgb,
    luminanceOfLinearRgb,
    rgbCss,
    type LinearRGB,
    type RGB,
} from './color';
import { elevationAtDistance, fieldValueAt, type CrossSection } from './crossSection';
import { WEHRLI_1985_SPECTRUM_400_700_NM } from './solarSpectrum';
import { ozoneChappuisTau, OZONE_CHAPPUIS_TAU_600 } from './ozone';
import type { CloudTableRow } from './cloudTable';
import { solarElevation } from './sun';
import {
    cloudClearTransition,
    cloudOverlapAt,
    cloudPhaseTransmission,
    DEFAULT_CLOUD_OVERLAP_POINTS,
    DEFAULT_CLOUD_PHASE_POINTS,
    type CloudOverlapPoint,
    type CloudPhasePoint,
} from './cloudOverlap';

export { linearRgbToSrgb, luminanceOfLinearRgb, rgbCss, rgbToHex, type LinearRGB, type RGB } from './color';

export const WAVELENGTHS = Array.from({ length: 301 }, (_, i) => 400 + i);

export interface FireRay {
    /** Selected solar-elevation sweep time, ms; null for an ad-hoc ray. */
    time: number | null;
    elevation: number;
    blocked: boolean;
    /** Polyline in section coordinates: x km from origin, z m MSL. */
    points: Array<{ x: number; z: number }>;
    rgb: RGB;
    css: string;
    spectrum: number[];
    tauCloud: number;
    tauAtm: number;
    tauAerosol: number; // 550 nm
    /** Constant above-model-top bias correction included in tauAtm. */
    tauExternal: number;
    /** Fixed horizon ozone Chappuis optical depth at 600 nm. */
    tauOzone600: number;
}

export interface AerosolOptions {
    /** Total vertical aerosol optical depth at 550 nm. */
    aod550: number;
    /** Exponential scale height of the aerosol layer, m. */
    scaleHeightM: number;
}

export const DEFAULT_AEROSOL: AerosolOptions = {
    aod550: 0.1,
    scaleHeightM: 2000,
};

/** Resolve the UI's AOD / scale-height inputs with the same defaults/clamps. */
export const aerosolOptionsFromUi = (
    aod550: number,
    scaleHeightKm: number,
): AerosolOptions => ({
    aod550: Math.max(0, Number.isFinite(aod550) ? aod550 : DEFAULT_AEROSOL.aod550),
    scaleHeightM:
        Math.max(
            0.2,
            Number.isFinite(scaleHeightKm)
                ? scaleHeightKm
                : DEFAULT_AEROSOL.scaleHeightM / 1000,
        ) * 1000,
});

export interface CloudGlow {
    rowIndex: number;
    baseZ: number; // m MSL
    rays: FireRay[];
    primary: FireRay;
    css: string;
}

export interface FireCloudResult {
    currentElevation: number;
    glows: CloudGlow[];
}

const EARTH_RADIUS_M = 6_371_000;
// Fit from scripts/refraction-fit.mjs (dry ISA standard atmosphere):
// R_eff(h) = R + 1270 km * exp(-h / 14 km), h = cloud-base MSL.
const REFRACTION_RADIUS_AMPLITUDE_M = 1_270_000;
const REFRACTION_RADIUS_SCALE_HEIGHT_M = 14_000;

/** Effective Earth radius for a ray launched from `baseZ` (m MSL). */
export const effectiveEarthRadiusM = (baseZ: number): number =>
    EARTH_RADIUS_M +
    REFRACTION_RADIUS_AMPLITUDE_M *
        Math.exp(-Math.max(0, baseZ) / REFRACTION_RADIUS_SCALE_HEIGHT_M);
const HEIGHT_SCALE = 8500; // m
const RAYLEIGH_VERTICAL = 0.1; // optical depth at 550 nm, vertical
const RAYLEIGH_EXP = 4.08;
/** Remaining Rayleigh column above the 16 km model top (with a slant margin). */
export const EXTERNAL_TAU_550 = 0.02;
const AEROSOL_EXP = 1.2;
export const CLOUD_EXTINCTION_MAX_ELEVATION_DEG = 5;
const GEOMETRY_STEP_KM = 10; // polyline / rendering sampling
const CLOUD_STEP_KM = 1; // cloud-overlap integration step
const TRACE_TAU_CAP = 700;

/**
 * Measured Wehrli 1985 AM0 solar spectrum on the 1 nm model grid. It is
 * normalized to its 400–700 nm maximum, matching the previous blackbody
 * reference's intensity convention while retaining Fraunhofer absorption.
 */
export const SOLAR_SPECTRUM = [...WEHRLI_1985_SPECTRUM_400_700_NM];

/** Very dim sodium/street-light fallback used only when a ray has no light. */
export const CITY_LIGHT_SPECTRUM = (() => {
    const raw = WAVELENGTHS.map(
        lambda =>
            Math.exp(-0.5 * Math.pow((lambda - 589) / 5, 2)) +
            0.25 * Math.exp(-0.5 * Math.pow((lambda - 610) / 9, 2)),
    );
    const max = Math.max(...raw);
    return raw.map(v => (v / max) * 0.15);
})();

const gaussian = (x: number, mu: number, s1: number, s2: number): number => {
    const s = x < mu ? s1 : s2;
    const t = (x - mu) / s;
    return Math.exp(-0.5 * t * t);
};

/** Wyman et al. multi-lobe approximation of CIE 1931 2-degree CMFs. */
const cmf = (lambda: number): [number, number, number] => {
    const x =
        1.056 * gaussian(lambda, 599.8, 37.9, 31.0) +
        0.362 * gaussian(lambda, 442.0, 16.0, 26.7) -
        0.065 * gaussian(lambda, 501.1, 20.4, 26.2);
    const y =
        0.821 * gaussian(lambda, 568.8, 46.9, 40.5) +
        0.286 * gaussian(lambda, 530.9, 16.3, 31.1);
    const z =
        1.217 * gaussian(lambda, 437.0, 11.8, 36.0) +
        0.681 * gaussian(lambda, 459.0, 26.0, 13.8);
    return [x, y, z];
};

/** CIE XYZ -> linear sRGB, without normalizing or gamma. */
export const spectrumToLinearRgb = (spectrum: number[]): LinearRGB => {
    let X = 0;
    let Y = 0;
    let Z = 0;
    for (let i = 0; i < WAVELENGTHS.length; i++) {
        const [x, y, z] = cmf(WAVELENGTHS[i]);
        X += spectrum[i] * x;
        Y += spectrum[i] * y;
        Z += spectrum[i] * z;
    }
    return {
        r: 3.2406 * X - 1.5372 * Y - 0.4986 * Z,
        g: -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
        b: 0.0557 * X - 0.204 * Y + 1.057 * Z,
    };
};

export const spectrumToRgb = (spectrum: number[]): RGB => {
    const total = spectrum.reduce((sum, v) => sum + Math.max(0, v), 0);
    // Direct sunlight must be allowed to go truly black. City lights are a
    // palette-only addition, not a floor for the physical sun spectrum.
    if (total <= 1e-9) return { r: 0, g: 0, b: 0 };
    const linear = spectrumToLinearRgb(spectrum);
    const max = Math.max(linear.r, linear.g, linear.b, 1e-9);
    return linearRgbToSrgb(linear, 1 / max);
};

/** Adaptive absolute exposure for one spectrum within a shared reference. */
export const adaptiveSpectrumToRgb = (
    spectrum: number[],
    referenceLuminance: number,
    exposureGain: number,
): RGB =>
    adaptiveToneMap(spectrumToLinearRgb(spectrum), referenceLuminance, exposureGain);

/**
 * Clouds seen above 5° local elevation are excluded from the fire-ray
 * cloud-extinction integral for robustness.
 */
export const cloudExtinctionApplies = (localElevationDeg: number): boolean =>
    localElevationDeg <= CLOUD_EXTINCTION_MAX_ELEVATION_DEG;

/** Local viewing angle from the 0 km ground point, accounting for ASL. */
export const localViewingAngleDeg = (
    heightM: number,
    groundM: number,
    xKm: number,
): number => {
    const dxM = Math.max(1e-6, xKm * 1000);
    return (Math.atan2(heightM - groundM, dxM) * 180) / Math.PI;
};

/**
 * Upward-opening parabola through the cloud base:
 * z = h + tan(elev)*x + x^2/(2R_eff).
 *
 * For the below-horizon elevations used by fire clouds (elev < 0), the vertex
 * is at positive x: x_v = -R_eff*tan(elev). At elev=0 it is x=0.
 */
export const rayHeightM = (baseZ: number, elevation: number, xKm: number): number => {
    const xM = xKm * 1000;
    const slope = Math.tan((elevation * Math.PI) / 180);
    const effectiveRadius = effectiveEarthRadiusM(baseZ);
    return baseZ + slope * xM + (xM * xM) / (2 * effectiveRadius);
};

/** Vertex x of this family, in km: -R_eff(baseZ) * tan(elevation). */
export const rayVertexKm = (elevation: number, baseZ: number): number =>
    (-effectiveEarthRadiusM(baseZ) * Math.tan((elevation * Math.PI) / 180)) / 1000;

export const horizonDistanceKm = (baseZ: number): number => {
    const effectiveRadius = effectiveEarthRadiusM(baseZ);
    return Math.sqrt((2 * effectiveRadius * Math.max(0, baseZ)) / 1e6);
};

export const maxVertexElevationDeg = (baseZ: number): number => {
    const effectiveRadius = effectiveEarthRadiusM(baseZ);
    return (
        (-Math.atan((horizonDistanceKm(baseZ) * 1000) / effectiveRadius) * 180) /
        Math.PI
    );
};

const traceRay = (
    section: CrossSection,
    baseZ: number,
    elevation: number,
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
): FireRay => {
    const points: Array<{ x: number; z: number }> = [];
    const groundZ = elevationAtDistance(section.points, 0) ?? 0;
    let airmass = 0;
    let aerosolAirmass = 0;
    let pClear = 1;
    let pCloudTransmitted = 0;
    let blocked = false;
    let prev: { x: number; z: number; cloud: number | null } | null = null;
    let exit = false;
    let nextPointX = 0;

    // Geometry is sampled every 10 km for rendering; the cloud-overlap
    // integral uses a finer 1 km step so short correlation lengths and the
    // 5° elevation mask are not crushed by the display sampling.
    for (let x = 0; x <= section.totalKm + 1e-6; x += CLOUD_STEP_KM) {
        const z = rayHeightM(baseZ, elevation, x);
        if (z > section.maxHeightM) {
            exit = true;
            break;
        }
        const terrain = elevationAtDistance(section.points, x) ?? 0;
        if (z < terrain) {
            // Do not append the underground point: the ray should stop at
            // the terrain edge, not draw a segment through the ground.
            blocked = true;
            break;
        }
        if (x >= nextPointX - 1e-6 || x >= section.totalKm - 1e-6) {
            points.push({ x, z });
            nextPointX = x + GEOMETRY_STEP_KM;
        }

        const cloud = fieldValueAt(section, 'cloud', x, z);
        if (prev) {
            const dx = x - prev.x;
            const dxM = dx * 1000;
            const dzM = z - prev.z;
            const dsM = Math.hypot(dxM, dzM);
            const dsKm = dsM / 1000;
            const density = Math.exp(-Math.max(0, z) / HEIGHT_SCALE);
            // HEIGHT_SCALE is metres: convert the path length too.
            airmass += (density * dsM) / HEIGHT_SCALE;
            // Aerosol follows local terrain: the exponential profile starts
            // at the ground below this sample, not at mean sea level.
            const aerosolScale = Math.max(100, aerosol.scaleHeightM);
            const heightAboveGroundM = Math.max(0, z - terrain);
            aerosolAirmass +=
                (Math.exp(-heightAboveGroundM / aerosolScale) * dsM) / aerosolScale;

            const localElevationDeg = localViewingAngleDeg(z, groundZ, x);
            if (
                cloud !== null &&
                prev.cloud !== null &&
                cloudExtinctionApplies(localElevationDeg)
            ) {
                // Opaque-cloud geometric occlusion: fit an ER/Markov
                // clear->cloud transition and convert its survival
                // probability into an effective optical-depth increment.
                const temperature = fieldValueAt(section, 't', x, z);
                const transition = cloudClearTransition(
                    prev.cloud / 100,
                    cloud / 100,
                    dx,
                    dzM,
                    cloudOverlapAt(overlap, temperature),
                );
                // Two-state clear/cloud transfer. Cloudy paths are attenuated
                // by the temperature-dependent phase extinction; clear paths
                // are not. The opaque limit is transmission=0.
                const transmission = cloudPhaseTransmission(phase, temperature, dsKm);
                const nextClear =
                    pClear * (1 - transition.a) + pCloudTransmitted * transition.b;
                const nextCloud =
                    (pClear * transition.a +
                        pCloudTransmitted * (1 - transition.b)) *
                    transmission;
                pClear = nextClear;
                pCloudTransmitted = nextCloud;
            }
        }
        prev = { x, z, cloud };
    }

    const cloudTransmission = Math.max(0, Math.min(1, pClear + pCloudTransmitted));
    const tauCloud =
        cloudTransmission > 0
            ? Math.min(TRACE_TAU_CAP, -Math.log(cloudTransmission))
            : TRACE_TAU_CAP;
    const tauExternal = !blocked && exit ? EXTERNAL_TAU_550 : 0;
    const tauAtm = RAYLEIGH_VERTICAL * airmass + tauExternal;
    const tauAerosol = Math.max(0, aerosol.aod550) * aerosolAirmass;
    const spectrum = WAVELENGTHS.map((lambda, i) => {
        if (blocked) return 0;
        const tau =
            tauAtm * Math.pow(lambda / 550, -RAYLEIGH_EXP) +
            tauAerosol * Math.pow(lambda / 550, -AEROSOL_EXP) +
            tauCloud +
            ozoneChappuisTau(lambda);
        return SOLAR_SPECTRUM[i] * Math.exp(-tau);
    });
    const rgb = spectrumToRgb(spectrum);
    return {
        time: null,
        elevation,
        blocked: blocked && !exit,
        points,
        rgb,
        css: rgbCss(rgb),
        spectrum,
        tauCloud,
        tauAtm,
        tauAerosol,
        tauExternal,
        tauOzone600: OZONE_CHAPPUIS_TAU_600,
    };
};

const colourGlowRays = (rays: FireRay[], exposureGain = 3.5): FireRay[] => {
    // Match the palette's stable solar reference and per-spectrum reference,
    // so a GLOW block has the same left-edge color as its palette.
    const solarReference = Math.max(
        1e-9,
        luminanceOfLinearRgb(spectrumToLinearRgb(SOLAR_SPECTRUM)),
    );
    return rays.map(ray => {
        const rayLuminance = Math.max(
            0,
            luminanceOfLinearRgb(spectrumToLinearRgb(ray.spectrum)),
        );
        const reference = Math.max(solarReference, rayLuminance);
        const rgb = adaptiveSpectrumToRgb(ray.spectrum, reference, exposureGain);
        return { ...ray, rgb, css: rgbCss(rgb) };
    });
};

export const computeGlowSeries = (
    section: CrossSection,
    baseZ: number,
    times: number[],
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
    exposureGain = 3.5,
): FireRay[] => {
    const origin = section.points.find(p => p.distanceKm <= 1);
    if (!origin) return [];
    const rays = times
        .map(time => {
            const elevation = solarElevation(
                origin.lat,
                origin.lon,
                new Date(time),
            );
            return { ...traceRay(section, baseZ, elevation, aerosol, overlap, phase), time };
        })
        .filter(ray => ray.elevation >= -8)
        .sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    return colourGlowRays(rays, exposureGain);
};

/** Trace an explicit elevation family (used by cloud-free manual rays). */
export const computeGlowSeriesAtElevations = (
    section: CrossSection,
    baseZ: number,
    elevations: number[],
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
    exposureGain = 3.5,
): FireRay[] => {
    const origin = section.points.find(p => p.distanceKm <= 1);
    if (!origin) return [];
    return colourGlowRays(
        elevations.map(e => traceRay(section, baseZ, e, aerosol, overlap, phase)),
        exposureGain,
    );
};

const fireGlowAtBase = (
    section: CrossSection,
    baseZ: number,
    currentElevation: number,
    aerosol: AerosolOptions,
    overlap: readonly CloudOverlapPoint[],
    phase: readonly CloudPhasePoint[],
    rowIndex: number,
): CloudGlow => {
    const elevations = [-4, -2, 0, 2, 4].map(d =>
        Math.max(-10, Math.min(80, currentElevation + d)),
    );
    const rays = elevations.map(e => traceRay(section, baseZ, e, aerosol, overlap, phase));
    const primary = rays[2];
    return { rowIndex, baseZ, rays, primary, css: primary.css };
};

/**
 * Fire rays from an arbitrary MSL height. This is used when the section has
 * no cloud layers, so clicking the canvas can still explore the ray geometry.
 */
export const computeFireCloudAtBase = (
    section: CrossSection,
    baseZ: number,
    currentElevation: number,
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
): FireCloudResult => {
    const origin = section.points.find(p => p.distanceKm <= 1);
    if (!origin) return { currentElevation, glows: [] };
    return {
        currentElevation,
        glows: [
            fireGlowAtBase(
                section,
                baseZ,
                currentElevation,
                aerosol,
                overlap,
                phase,
                -1,
            ),
        ],
    };
};

export const computeFireCloud = (
    section: CrossSection,
    rows: CloudTableRow[],
    currentElevation: number,
    aerosol: AerosolOptions = DEFAULT_AEROSOL,
    overlap: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS,
    phase: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS,
): FireCloudResult => {
    const origin = section.points.find(p => p.distanceKm <= 1);
    if (!origin) return { currentElevation, glows: [] };
    const glows: CloudGlow[] = rows.map((row, rowIndex) =>
        fireGlowAtBase(
            section,
            row.baseZ + origin.elevation,
            currentElevation,
            aerosol,
            overlap,
            phase,
            rowIndex,
        ),
    );
    return { currentElevation, glows };
};
