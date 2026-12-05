/**
 * Synthetic payloads and helpers for the section-loader/cache tests.
 */

import { buildCrossSection, type CrossSection, type LinePoint } from '../../src/lib/crossSection';
import { buildCrossPoint } from '../../src/lib/crossPoint';
import type { SoundingPayloadLike } from '../../src/lib/soundingPayload';

export const makeSoundingPayload = (ts: number, elevation = 0): SoundingPayloadLike => ({
    data: {
        ts: [ts],
        pressure: [1000],
        temperature: [293.15],
        wind: [5],
        windDir: [270],
    },
    header: { elevation },
    sounding: {
        'temp-1000h': [293.15],
        'dewPoint-1000h': [283.15],
        'rh-1000h': [50],
        'cloud-1000h': [10],
        'gh-1000h': [elevation],
        'wind-1000h': [5],
        'windDir-1000h': [270],
        'temp-850h': [283.15],
        'dewPoint-850h': [273.15],
        'rh-850h': [50],
        'cloud-850h': [30],
        'gh-850h': [elevation + 1500],
        'wind-850h': [10],
        'windDir-850h': [280],
    },
});

export const makeLinePoints = (count: number): LinePoint[] =>
    Array.from({ length: count }, (_, index) => ({
        lat: 50 + index * 0.01,
        lon: index * 0.02,
        distanceKm: index * 50,
    }));

export const makeSectionForFire = (targetTs: number): CrossSection => {
    const points = makeLinePoints(3).map(point => {
        const crossPoint = buildCrossPoint(point, makeSoundingPayload(targetTs), targetTs);
        if (!crossPoint) throw new Error('test fixture: could not build a cross point');
        return crossPoint;
    });
    return buildCrossSection(
        { lat: 50, lon: 0 },
        { lat: 50.02, lon: 0.04 },
        points,
        0,
    );
};

export const makeSectionRequest = (count: number, targetTs: number) => ({
    start: { lat: 50, lon: 0 },
    end: { lat: 50 + (count - 1) * 0.01, lon: (count - 1) * 0.02 },
    linePoints: makeLinePoints(count),
    model: 'ecmwf',
    targetTs,
});

export interface CapturedLogger {
    logs: unknown[][];
    warnings: unknown[][];
    log(...args: any[]): void;
    warn(...args: any[]): void;
}

export const captureLogger = (): CapturedLogger => {
    const logs: unknown[][] = [];
    const warnings: unknown[][] = [];
    return {
        logs,
        warnings,
        log(...args: any[]) {
            logs.push(args);
        },
        warn(...args: any[]) {
            warnings.push(args);
        },
    };
};

export interface Deferred<T> {
    promise: Promise<T>;
    resolve(value: T): void;
}

export const deferred = <T>(): Deferred<T> => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(res => {
        resolve = res;
    });
    return { promise, resolve };
};
