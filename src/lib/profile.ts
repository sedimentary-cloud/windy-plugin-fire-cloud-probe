/**
 * Types and payload extraction for a Windy v3 point-forecast response.
 *
 * The heavy lifting (turning a payload into a Skew-T profile) lives in
 * `profileFromPoint.ts` / `crossSection.levelsFromSounding`; this module only
 * keeps the boundary types and the response-unwrapping helper.
 */

import type { ProfileLevel } from './thermo';

export interface SoundingHash {
    [key: string]: number[] | undefined;
    dewPoint?: number[];
    ts?: number[];
}

export interface SoundingPayloadLike {
    data: {
        ts?: number[];
        pressure: number[];
        temperature: number[];
        wind: number[];
        windDir: number[];
    };
    header?: {
        availableLevels?: string[];
        /** Model terrain elevation (m ASL). */
        elevation?: number;
    };
    sounding?: SoundingHash;
}

export interface Profile {
    levels: ProfileLevel[];
    /** m ASL */
    elevation: number;
    /** hPa */
    surfacePressure: number;
    /** ms */
    ts: number;
}

/**
 * The v3 point-forecast response can arrive wrapped in more than one way
 * depending on client version. Pick the object that actually owns `sounding`.
 */
export const pickSoundingPayload = (response: unknown): SoundingPayloadLike | null => {
    const r = response as Record<string, any> | null;
    const candidates = [r, r?.data, r?.data?.data, r?.data?.data?.data];
    const picked =
        candidates.find(c => c && typeof c === 'object' && c.sounding) ??
        candidates.find(c => c && typeof c === 'object' && c.header) ??
        r?.data ??
        r;
    return (picked as SoundingPayloadLike) ?? null;
};
