/**
 * Shared types for the multi-scheme ice-crystal habit assessment.
 *
 * A scheme receives the full HabitContext instead of only (temperature,
 * supersaturation). This keeps room for future latitude/longitude,
 * pressure-level or stability-dependent rules without changing every scheme
 * signature or caller.
 */

export type HabitBroad = 'plate' | 'column' | 'prism' | 'equant' | 'liquid' | 'uncertain';

export interface HabitContext {
    /** Temperature in degrees Celsius. */
    tempC: number;
    /** Ice supersaturation as a fraction (0.1 = 10 %). */
    si: number;
    /** Reserved for latitude-aware habit rules. */
    lat?: number;
    /** Reserved for longitude-aware habit rules. */
    lon?: number;
    /** Reserved for pressure-level dependent rules. */
    pressureHpa?: number;
    /** Reserved for atmospheric-stability dependent rules, K/km. */
    stabilityKPerKm?: number;
}

export interface SchemeHabit {
    scheme: string;
    broad: HabitBroad;
    sub: string;
    transition?: boolean;
}

export interface HabitGroup {
    broad: HabitBroad;
    subs: string[];
    schemes: string[];
}

export interface HabitSet {
    groups: HabitGroup[];
    /** e.g. "plate (plate, sectored plate) · column (bullet rosette)" */
    display: string;
    transition: boolean;
    disagreement: boolean;
}

export interface HabitScheme {
    /** Stable machine-readable id, useful for diagnostics and tests. */
    id: string;
    /** Human-readable scheme name used in the result's `scheme` field. */
    label: string;
    classify(context: HabitContext): SchemeHabit | null;
}
