/**
 * Windy point-forecast request boundary.
 *
 * This is the only module in the section pipeline that imports `@windy/fetch`;
 * the loader receives `fetchPointForecast` through dependency injection so its
 * concurrency/abort/cache logic can be tested in Node.
 */

import { getPointForecastData } from '@windy/fetch';
import {
    pickSoundingPayload,
    type SoundingPayloadLike,
} from '../lib/soundingPayload';

export interface ForecastPoint {
    lat: number;
    lon: number;
}

export const FORECAST_TIMEOUT_MS = 20_000;

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('request timeout')), ms);
        promise.then(
            value => {
                clearTimeout(timer);
                resolve(value);
            },
            error => {
                clearTimeout(timer);
                reject(error);
            },
        );
    });

export const fetchPointForecast = async (
    model: string,
    point: ForecastPoint,
    days: number,
    signal: AbortSignal,
): Promise<SoundingPayloadLike | null> => {
    const response = await withTimeout(
        getPointForecastData(
            model as never,
            {
                lat: point.lat,
                lon: point.lon,
                step: 1,
                days,
                interpolate: true,
            },
            { header: true, sounding: true },
            { abortSignal: signal },
        ),
        FORECAST_TIMEOUT_MS,
    );
    return pickSoundingPayload(response);
};
