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

export type HabitFamily =
    | 'column'
    | 'plane'
    | 'column_plane'
    | 'aggregate'
    | 'rimed'
    | 'germ'
    | 'irregular'
    | 'other_solid';

export type HabitForm =
    | 'column'
    | 'needle'
    | 'sheath'
    | 'solid_column'
    | 'hollow_column'
    | 'long_column'
    | 'pyramid'
    | 'bullet'
    | 'bullet_rosette'
    | 'plate'
    | 'thick_plate'
    | 'skeletal_plate'
    | 'sector'
    | 'broad_branch'
    | 'stellar'
    | 'dendrite'
    | 'fern'
    | 'composite_plane'
    | 'capped_column'
    | 'crossed_plate'
    | 'gohei_twin'
    | 'spearhead'
    | 'seagull'
    | 'polyhedral'
    | 'polycrystal'
    | 'quasi_spheroid'
    | 'trigonal'
    | 'irregular'
    | 'broken'
    | 'graupel'
    | 'hail';

export interface SchemeHabit {
    scheme: string;
    broad: HabitBroad;
    sub: string;
    transition?: boolean;
}

export interface ClassifiedSchemeHabit extends SchemeHabit {
    family: HabitFamily | null;
    form: HabitForm | null;
}

export interface HabitGroup {
    broad: HabitBroad;
    /** Canonical Kikuchi family; null for liquid/uncertain states. */
    family: HabitFamily | null;
    /** Canonical forms detected inside this legacy broad group. */
    forms: HabitForm[];
    subs: string[];
    schemes: string[];
}

export interface HabitPriorCandidate {
    form: HabitForm;
    /** Relative strength inside this prior; not a probability. */
    weight: number;
}

export interface HabitPrior {
    id: string;
    label: string;
    source: string;
    sourceKind: HabitSourceKind;
    fidelity: HabitFidelity;
    note: string;
    at(context: HabitContext): HabitPriorCandidate[];
}

export interface HabitPriorResult extends HabitPriorCandidate {
    /** Priors that nominated this form. */
    schemes: string[];
}

export interface HabitSet {
    groups: HabitGroup[];
    /** Candidate forms suggested by observational priors; never used as a hard decision. */
    priors: HabitPriorResult[];
    /** e.g. "plate (plate, sectored plate) · column (bullet rosette)" */
    display: string;
    transition: boolean;
    disagreement: boolean;
}

export type HabitSourceKind =
    | 'growth-diagram'
    | 'field-observation'
    | 'dimensions-study'
    | 'heuristic';

export type HabitFidelity = 'direct' | 'approximate' | 'derived' | 'unverified';

export interface HabitScheme {
    /** Stable machine-readable id, useful for diagnostics and tests. */
    id: string;
    /** Human-readable scheme name used in the result's `scheme` field. */
    label: string;
    /** Source paper/experiment. */
    source: string;
    /** What kind of evidence the source provides. */
    sourceKind: HabitSourceKind;
    /** How closely this rule follows the source. */
    fidelity: HabitFidelity;
    /** Short note about the mapping or its limitations. */
    note: string;
    classify(context: HabitContext): SchemeHabit | null;
}
