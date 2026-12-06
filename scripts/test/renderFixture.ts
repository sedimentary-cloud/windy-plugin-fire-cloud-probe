import {
    buildCrossSection,
    type CrossPoint,
    type CrossSection,
    type Level,
} from '../../src/lib/crossSection';
import { WAVELENGTHS, type FireCloudResult, type FireRay } from '../../src/lib/fireCloud';
import {
    drawCrossSection,
    type CrossSectionRenderOptions,
} from '../../src/render/crossSection';
import { RecordingContext2D, installPath2D } from './recordingContext';

declare const require: (id: string) => any;

const makeLevel = (
    p: number,
    z: number,
    t: number,
    cloud: number,
    wind: number,
    windDir: number,
): Level => ({
    p,
    z,
    t,
    td: t - 12,
    rh: Math.max(5, Math.min(100, 70 - (t - 20) * 2)),
    cloud,
    wind,
    windDir,
});

const makePoints = (): CrossPoint[] => {
    const heights = [
        { p: 1000, z: 0, t: 20, cloud: 0, wind: 4, windDir: 250 },
        { p: 850, z: 1500, t: 10, cloud: 20, wind: 9, windDir: 260 },
        { p: 700, z: 3000, t: 0, cloud: 80, wind: 15, windDir: 270 },
        { p: 500, z: 5500, t: -15, cloud: 45, wind: 24, windDir: 285 },
        { p: 300, z: 9000, t: -40, cloud: 12, wind: 34, windDir: 300 },
        { p: 200, z: 12000, t: -55, cloud: 0, wind: 42, windDir: 315 },
    ];
    return [0, 1, 2].map(index => {
        const elevation = index * 700;
        const levels = heights.map(h => makeLevel(h.p, h.z + elevation, h.t, h.cloud, h.wind, h.windDir));
        return {
            lat: 50 + index * 0.09,
            lon: 0 + index * 0.14,
            distanceKm: index * 500,
            elevation,
            validTs: 1_700_000_000_000 + index * 3_600_000,
            levels,
            cloudBands: [
                {
                    lowZ: 2200 + elevation,
                    highZ: 4200 + elevation,
                    peakZ: 3200 + elevation,
                    peakCloud: 80,
                },
            ],
        };
    });
};

const makeRay = (elevation: number, time: number): FireRay => ({
    time,
    elevation,
    blocked: false,
    points: [
        { x: 0, z: 3300 },
        { x: 100, z: 3600 },
        { x: 200, z: 4100 },
        { x: 300, z: 4800 },
    ],
    rgb: { r: 255, g: 132, b: 72 },
    css: 'rgb(255,132,72)',
    spectrum: Array.from({ length: WAVELENGTHS.length }, (_, i) => Math.max(0, 1 - i / 300)),
    tauCloud: 0.21,
    tauAtm: 0.08,
    tauAerosol: 0.04,
    tauExternal: 0,
    tauOzone600: 0,
});

const makeFireCloud = (): FireCloudResult => {
    const rays = [makeRay(-4, 1_700_000_000_000), makeRay(-2, 1_700_000_060_000), makeRay(0, 1_700_000_120_000)];
    return {
        currentElevation: -2,
        glows: [
            {
                rowIndex: 0,
                baseZ: 3300,
                rays,
                primary: rays[1],
                css: rays[1].css,
            },
        ],
    };
};

const makeGlowSeries = (): FireRay[] => [
    makeRay(-4, 1_700_000_000_000),
    makeRay(-3, 1_700_000_060_000),
    makeRay(-2, 1_700_000_120_000),
    makeRay(-1, 1_700_000_180_000),
    makeRay(0, 1_700_000_240_000),
];

export interface RenderCase {
    name: string;
    width: number;
    height: number;
    options: CrossSectionRenderOptions;
}

export const buildRenderCases = (): RenderCase[] => {
    const section: CrossSection = buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50.18, lon: 0.28 },
        makePoints(),
        0,
    );
    const fireCloud = makeFireCloud();
    const glowSeries = makeGlowSeries();

    return [
        {
            name: 'cloud-overlays',
            width: 900,
            height: 500,
            options: {
                section,
                variable: 'cloud',
                showClouds: true,
                showBarbs: true,
                showFireRays: true,
                barbProjection: 'projected',
                azimuth: 90,
                selectedDistanceKm: 250,
                fireCloud,
                glowSeries,
                selectedCloudLayer: 0,
            },
        },
        {
            name: 'temperature-no-overlays',
            width: 640,
            height: 360,
            options: {
                section,
                variable: 't',
                showClouds: false,
                showBarbs: false,
                showFireRays: false,
                barbProjection: 'direction',
                azimuth: 90,
                selectedDistanceKm: null,
                fireCloud: null,
                glowSeries: [],
                selectedCloudLayer: null,
            },
        },
        {
            name: 'rh-direction-ray-fallback',
            width: 820,
            height: 460,
            options: {
                section,
                variable: 'rh',
                showClouds: false,
                showBarbs: true,
                showFireRays: true,
                barbProjection: 'direction',
                azimuth: 135,
                selectedDistanceKm: 750,
                fireCloud,
                glowSeries: [],
                selectedCloudLayer: 99,
            },
        },
    ];
};

export interface RenderCaseResult {
    name: string;
    width: number;
    height: number;
    calls: unknown[][];
}

export const renderCases = (): RenderCaseResult[] => {
    installPath2D();
    return buildRenderCases().map(testCase => {
        const context = new RecordingContext2D();
        drawCrossSection(
            context as unknown as CanvasRenderingContext2D,
            testCase.width,
            testCase.height,
            testCase.options,
        );
        return {
            name: testCase.name,
            width: testCase.width,
            height: testCase.height,
            calls: context.calls,
        };
    });
};

/** Full call log, written to build-test/ only when the golden check fails. */
export const buildRenderSnapshot = (): string =>
    `${JSON.stringify({ version: 1, cases: renderCases() }, null, 2)}\n`;

/** Small, reviewable fingerprint stored in the repository. */
export const buildRenderGolden = (): { version: number; cases: unknown[] } => {
    const { createHash } = require('node:crypto');
    const cases = renderCases().map(testCase => ({
        name: testCase.name,
        width: testCase.width,
        height: testCase.height,
        callCount: testCase.calls.length,
        sha256: createHash('sha256').update(JSON.stringify(testCase.calls)).digest('hex'),
    }));
    return { version: 1, cases };
};
