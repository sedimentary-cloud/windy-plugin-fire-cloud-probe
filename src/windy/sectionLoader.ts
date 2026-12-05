/**
 * Section loading pipeline: point requests, concurrency, abort/sequencing and
 * cache usage. Windy networking is injected, so this class is testable in Node.
 */

import { buildCrossPoint } from '../lib/crossPoint';
import {
    buildCrossSection,
    type CrossPoint,
    type CrossSection,
    type LatLon,
    type LinePoint,
} from '../lib/crossSection';
import type { SoundingPayloadLike } from '../lib/soundingPayload';
import type { SectionCache } from './sectionCache';

export type FetchForecast = (
    model: string,
    point: LinePoint,
    days: number,
    signal: AbortSignal,
) => Promise<SoundingPayloadLike | null>;

export interface LoaderLogger {
    log(...args: any[]): void;
    warn(...args: any[]): void;
}

export interface SectionLoaderOptions {
    fetchForecast: FetchForecast;
    cache: SectionCache;
    /** Maximum simultaneous point requests. Defaults to 5. */
    concurrency?: number;
    /** Monotonic clock for request duration. Defaults to performance.now. */
    now?: () => number;
    /** Wall clock for the `days` request window. Defaults to Date.now. */
    dateNow?: () => number;
    logger?: LoaderLogger;
}

export interface SectionRequest {
    start: LatLon;
    end: LatLon;
    linePoints: LinePoint[];
    model: string;
    targetTs: number;
}

export interface SectionLoaderStats {
    fetchMs: number;
    failures: number;
    cacheHits: number;
    targetTs: number;
}

export interface SectionLoaderResult {
    /** null when every point failed (the caller keeps the previous section). */
    section: CrossSection | null;
    stats: SectionLoaderStats;
}

const DAY_MS = 86_400_000;
const DEFAULT_CONCURRENCY = 5;

export class SectionLoader {
    private runId = 0;
    private controller: AbortController | null = null;

    constructor(private readonly options: SectionLoaderOptions) {}

    async load(request: SectionRequest): Promise<SectionLoaderResult | null> {
        const run = ++this.runId;
        this.controller?.abort();
        const controller = new AbortController();
        this.controller = controller;

        const now = this.options.now ?? (() => performance.now());
        const dateNow = this.options.dateNow ?? (() => Date.now());
        const logger = this.options.logger ?? console;
        const concurrency = Math.max(1, this.options.concurrency ?? DEFAULT_CONCURRENCY);
        const targetTs = request.targetTs;
        const days = Math.max(2, Math.ceil((targetTs - dateNow()) / DAY_MS) + 1);
        const started = now();

        const results: Array<CrossPoint | null> = new Array(request.linePoints.length).fill(null);
        let cursor = 0;
        let failed = 0;
        let cacheHits = 0;

        const loadPoint = async (index: number): Promise<void> => {
            const point = request.linePoints[index];
            const pointStart = now();
            try {
                let payload: SoundingPayloadLike | null = null;
                const cached = this.options.cache.get(request.model, point, targetTs);
                if (cached) {
                    cacheHits++;
                    logger.log(
                        `[cross] cache hit ${point.lat.toFixed(4)},${point.lon.toFixed(4)}`,
                    );
                    payload = cached;
                } else {
                    const fetched = await this.options.fetchForecast(
                        request.model,
                        point,
                        days,
                        controller.signal,
                    );
                    if (fetched?.sounding) {
                        this.options.cache.set(request.model, point, fetched);
                        payload = fetched;
                    }
                }

                const crossPoint = payload ? buildCrossPoint(point, payload, targetTs) : null;
                results[index] = crossPoint;

                const pointMs = Math.round(now() - pointStart);
                if (crossPoint === null) {
                    failed++;
                    logger.warn(
                        `[cross] point ${index + 1}/${request.linePoints.length} failed in ${pointMs} ms`,
                        point,
                    );
                } else {
                    logger.log(
                        `[cross] point ${index + 1}/${request.linePoints.length} ${pointMs} ms, ` +
                            `${crossPoint.levels.length} levels`,
                        point,
                    );
                }
            } catch {
                results[index] = null;
                failed++;
                const pointMs = Math.round(now() - pointStart);
                logger.warn(
                    `[cross] point ${index + 1}/${request.linePoints.length} failed in ${pointMs} ms`,
                    point,
                );
            }
        };

        const worker = async (): Promise<void> => {
            while (cursor < request.linePoints.length) {
                const index = cursor++;
                if (run !== this.runId) return;
                await loadPoint(index);
            }
        };

        const workerCount = Math.min(concurrency, request.linePoints.length);
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
        if (run !== this.runId) return null;

        const fetchMs = Math.round(now() - started);
        const ok = results.filter((point): point is CrossPoint => point !== null);
        const stats: SectionLoaderStats = { fetchMs, failures: failed, cacheHits, targetTs };
        if (ok.length === 0) return { section: null, stats };

        return {
            section: buildCrossSection(request.start, request.end, ok, failed),
            stats,
        };
    }

    /** Cancel any in-flight load; the promise resolves to null. */
    abort(): void {
        this.runId++;
        this.controller?.abort();
        this.controller = null;
    }
}
