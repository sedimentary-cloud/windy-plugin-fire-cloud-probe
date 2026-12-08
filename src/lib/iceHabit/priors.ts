/**
 * Observational priors.
 *
 * These sources report habit populations/frequencies, not deterministic
 * T/RH decision trees. Their candidates therefore live in a separate
 * `priors` field and must not be unioned into the deterministic groups.
 * Weights are relative strengths, not probabilities.
 */

import type { HabitContext, HabitPrior, HabitPriorCandidate } from './types';

const candidate = (form: HabitPriorCandidate['form'], weight: number): HabitPriorCandidate => ({
    form,
    weight,
});

export const HABIT_PRIORS: readonly HabitPrior[] = [
    {
        id: 'orikasa-murakami-2015',
        label: 'Orikasa & Murakami 2015 (HYVIS)',
        source: 'Orikasa & Murakami 2015, JMSJ 93, 143-155',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Midlatitude cirrus HYVIS frequencies, reduced to qualitative temperature candidates.',
        at({ tempC, si }: HabitContext): HabitPriorCandidate[] {
            if (si < -0.001) return [];
            if (tempC > -20) return [candidate('plate', 0.7), candidate('column', 0.3)];
            if (tempC > -60) {
                return [
                    candidate('column', 0.55),
                    candidate('bullet', 0.25),
                    candidate('plate', 0.2),
                ];
            }
            return [candidate('bullet_rosette', 0.5), candidate('column', 0.5)];
        },
    },
    {
        id: 'ttl-cirrus-woods-2018',
        label: 'TTL cirrus (Woods 2018)',
        source: 'Woods et al. 2018, JGR Atmos. 123, 6053-6069',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'TTL cirrus: quasi-spheroids dominate cold end; faceted columns/plates/rosettes increase toward warmer T.',
        at({ tempC, si }: HabitContext): HabitPriorCandidate[] {
            if (si < -0.001 || tempC > -40) return [];
            if (tempC > -60) {
                return [
                    candidate('quasi_spheroid', 0.45),
                    candidate('plate', 0.2),
                    candidate('column', 0.2),
                    candidate('bullet_rosette', 0.15),
                ];
            }
            return [
                candidate('quasi_spheroid', 0.7),
                candidate('column', 0.15),
                candidate('bullet_rosette', 0.1),
                candidate('plate', 0.05),
            ];
        },
    },
    {
        id: 'kikuchi-hogan-1979',
        label: 'Kikuchi & Hogan 1979 (South Pole diamond dust)',
        source: 'Kikuchi & Hogan 1979, JMSJ 57, 180-190',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Polar diamond-dust observations; qualitative column/plate candidate mix, not a global rule.',
        at({ tempC, si }: HabitContext): HabitPriorCandidate[] {
            if (si < -0.001 || tempC > -25) return [];
            return [candidate('solid_column', 0.5), candidate('plate', 0.3), candidate('bullet', 0.2)];
        },
    },
    {
        id: 'walden-2003-antarctic',
        label: 'Walden et al. 2003 (Antarctic Plateau)',
        source: 'Walden, Warren & Tuttle 2003, J. Appl. Meteor. 42, 1391-1405',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Antarctic winter ice crystals: plates, columns, needles and irregulars; qualitative mix.',
        at({ tempC, si }: HabitContext): HabitPriorCandidate[] {
            if (si < -0.001 || tempC > -30) return [];
            return [
                candidate('plate', 0.35),
                candidate('solid_column', 0.3),
                candidate('needle', 0.15),
                candidate('irregular', 0.2),
            ];
        },
    },
    {
        id: 'murray-2015-trigonal',
        label: 'Murray et al. 2015 (trigonal ice)',
        source: 'Murray et al. 2015, BAMS 96, 1519-1531',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Trigonal crystals are a rare low-temperature candidate, not a default habit.',
        at({ tempC, si }: HabitContext): HabitPriorCandidate[] {
            if (si < -0.001 || tempC > -10 || tempC < -80) return [];
            return [candidate('trigonal', 0.2), candidate('plate', 0.4), candidate('column', 0.4)];
        },
    },
];
