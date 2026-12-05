/**
 * Small LRU cache for point-forecast payloads.
 *
 * A cached payload is reusable for any target time covered by its own time
 * grid (within half a time step of the edges). The key deliberately mirrors
 * the old inline cache: model + lat/lon rounded to five decimals.
 */

import type { SoundingPayloadLike } from '../lib/soundingPayload';

export interface ForecastPoint {
    lat: number;
    lon: number;
}

export const CACHE_LIMIT = 60;

export class SectionCache {
    private readonly entries = new Map<string, SoundingPayloadLike>();

    constructor(private readonly limit = CACHE_LIMIT) {}

    get size(): number {
        return this.entries.size;
    }

    key(model: string, point: ForecastPoint): string {
        return `${model}|${point.lat.toFixed(5)}|${point.lon.toFixed(5)}`;
    }

    /** Payload for `targetTs`, or null when absent / outside the cached grid. */
    get(model: string, point: ForecastPoint, targetTs: number): SoundingPayloadLike | null {
        const key = this.key(model, point);
        const payload = this.entries.get(key);
        if (!payload) return null;

        const times: number[] = payload.data?.ts ?? [];
        if (times.length === 0) return null;
        const step = times.length > 1 ? Math.abs(times[1] - times[0]) : 3_600_000;
        if (targetTs < times[0] - step / 2 || targetTs > times[times.length - 1] + step / 2) {
            return null;
        }

        // LRU touch.
        this.entries.delete(key);
        this.entries.set(key, payload);
        return payload;
    }

    set(model: string, point: ForecastPoint, payload: SoundingPayloadLike): void {
        const times: number[] = payload.data?.ts ?? [];
        if (times.length === 0) return;

        const key = this.key(model, point);
        this.entries.delete(key);
        this.entries.set(key, payload);
        while (this.entries.size > this.limit) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.entries.delete(oldest);
        }
    }

    clear(): void {
        this.entries.clear();
    }
}
