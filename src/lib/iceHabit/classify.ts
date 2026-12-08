/**
 * Combine the literature schemes into the set of plausible habits.
 *
 * There is no single accepted habit temperature threshold and the schemes
 * disagree; this module deliberately keeps the union instead of picking one.
 */

import { HABIT_SCHEMES } from './schemes';
import { HABIT_PRIORS } from './priors';
import { HABIT_FORM_ORDER, resolveHabitShape } from './taxonomy';
import type {
    ClassifiedSchemeHabit,
    HabitBroad,
    HabitContext,
    HabitForm,
    HabitGroup,
    HabitPriorResult,
    HabitSet,
} from './types';

const ORDER: HabitBroad[] = ['plate', 'column', 'prism', 'equant', 'liquid', 'uncertain'];

/** Shared display/deduplication order for broad habit categories. */
export const HABIT_ORDER: HabitBroad[] = ORDER;

/** Assess all schemes for one full context. */
export const assessHabits = (context: HabitContext): HabitSet => {
    const results: ClassifiedSchemeHabit[] = [];
    for (const scheme of HABIT_SCHEMES) {
        const result = scheme.classify(context);
        if (result) results.push({ ...result, ...resolveHabitShape(result) });
    }
    const map = new Map<HabitBroad, HabitGroup>();

    for (const result of results) {
        const group = map.get(result.broad) ?? {
            broad: result.broad,
            family: null,
            forms: [],
            subs: [],
            schemes: [],
        };
        if (group.family === null) group.family = result.family;
        if (result.form && !group.forms.includes(result.form)) {
            group.forms.push(result.form);
        }
        if (!group.subs.includes(result.sub)) {
            group.subs.push(result.sub);
        }
        if (!group.schemes.includes(result.scheme)) {
            group.schemes.push(result.scheme);
        }
        map.set(result.broad, group);
    }

    const groups = Array.from(map.values()).sort(
        (a, b) => ORDER.indexOf(a.broad) - ORDER.indexOf(b.broad),
    );
    const display = groups
        .map(g => {
            const subs = g.subs.filter(s => s !== g.broad);
            return subs.length > 0 ? `${g.broad} (${subs.join(', ')})` : g.broad;
        })
        .join(' · ');
    const faceted = groups.filter(g => g.broad !== 'liquid' && g.broad !== 'uncertain');
    const disagreement = faceted.length > 1;
    const transition = disagreement || results.some(r => r.transition);

    const priorMap = new Map<HabitForm, { weight: number; schemes: Set<string> }>();
    for (const prior of HABIT_PRIORS) {
        for (const candidate of prior.at(context)) {
            if (!(candidate.weight > 0)) continue;
            const entry = priorMap.get(candidate.form) ?? {
                weight: 0,
                schemes: new Set<string>(),
            };
            entry.weight = Math.max(entry.weight, candidate.weight);
            entry.schemes.add(prior.label);
            priorMap.set(candidate.form, entry);
        }
    }
    const priors: HabitPriorResult[] = Array.from(priorMap.entries())
        .map(([form, entry]) => ({
            form,
            weight: entry.weight,
            schemes: Array.from(entry.schemes),
        }))
        .sort(
            (a, b) =>
                b.weight - a.weight ||
                HABIT_FORM_ORDER.indexOf(a.form) - HABIT_FORM_ORDER.indexOf(b.form),
        );

    return { groups, priors, display, transition, disagreement };
};

/**
 * Backwards-compatible scalar API. New code should call assessHabits() with
 * a HabitContext so future position/stability fields are available.
 */
export const habitSet = (tC: number, si: number): HabitSet =>
    assessHabits({ tempC: tC, si });

/** Extra context that can be supplied by future callers. */
export type HabitExtraContext = Omit<HabitContext, 'tempC' | 'si'>;

export const iceHabitsAt = (
    tC: number,
    extra: HabitExtraContext = {},
): HabitBroad[] =>
    assessHabits({ ...extra, tempC: tC, si: 0 }).groups
        .filter(group => group.broad !== 'uncertain')
        .sort(
            (a, b) =>
                b.schemes.length - a.schemes.length ||
                ORDER.indexOf(a.broad) - ORDER.indexOf(b.broad),
        )
        .map(group => group.broad);

export const majorIceHabit = (tC: number, extra: HabitExtraContext = {}): HabitBroad =>
    iceHabitsAt(tC, extra)[0] ?? 'uncertain';

/** Cloud Probe's potential mixed-phase range: below freezing but above -38 °C. */
export const isMixedPhaseTemperature = (tC: number): boolean => tC < 0 && tC > -38;
