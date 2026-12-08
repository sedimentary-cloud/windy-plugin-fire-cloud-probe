/**
 * Literature-based ice-crystal habit schemes.
 *
 * These are rule approximations, not digitized habit diagrams. Each scheme
 * reads a HabitContext so future inputs (position, pressure, stability) can
 * be added without changing the scheme interface.
 */

import { satVapourPressureHpa, satVapourPressureIce } from '../thermo';
import type { HabitContext, HabitScheme, SchemeHabit } from './types';

const liquid = (scheme: string): SchemeHabit => ({ scheme, broad: 'liquid', sub: 'liquid' });
const uncertain = (scheme: string, sub = 'sublimating / no growth'): SchemeHabit => ({
    scheme,
    broad: 'uncertain',
    sub,
});

const esw = satVapourPressureHpa;
const esi = (tC: number): number => satVapourPressureIce(tC) / 100;

/** Ice supersaturation at water saturation, as a fraction. */
const siWater = (tC: number): number => {
    const ei = esi(tC);
    return ei > 0 ? esw(tC) / ei - 1 : NaN;
};

/**
 * Classic laboratory diagram (Nakaya 1954; Hallett & Mason 1958).
 * The diagrams stop around -40 C; there is no classic plate branch below it.
 * Above/below water saturation matters, so fixed Si thresholds are not used.
 */
const classic = ({ tempC: tC, si }: HabitContext): SchemeHabit => {
    const scheme = 'Nakaya/Hallett-Mason';
    if (tC >= 0) return liquid(scheme);
    if (si < -0.001) return uncertain(scheme);

    const wet = si >= siWater(tC);

    if (tC > -3) {
        return { scheme, broad: 'plate', sub: wet ? 'thin / dendritic plate' : 'thick plate' };
    }
    if (tC > -6) {
        return { scheme, broad: 'column', sub: wet ? 'needle' : 'hollow column' };
    }
    if (tC > -8) {
        return { scheme, broad: 'column', sub: wet ? 'hollow column' : 'solid column' };
    }
    if (tC > -12) {
        return { scheme, broad: 'plate', sub: wet ? 'sectored plate' : 'thick plate' };
    }
    if (tC > -17) {
        return { scheme, broad: 'plate', sub: wet ? 'dendrite' : 'thick plate' };
    }
    if (tC > -22) {
        return { scheme, broad: 'plate', sub: wet ? 'sectored plate' : 'thick plate' };
    }
    if (tC > -40) {
        return { scheme, broad: 'prism', sub: wet ? 'hollow prism' : 'solid prism' };
    }
    return uncertain(scheme, 'beyond classic diagram (< -40 °C)');
};

/**
 * Bailey & Hallett (2009): plates 0..-4, columns -4..-8, plates -8..-20,
 * polycrystalline plate regime -20..-40, columnar -40..-70.
 * Rosettes need Si ~0.25; low Si is compact polycrystal / short column.
 */
const bailey = ({ tempC: tC, si }: HabitContext): SchemeHabit => {
    const scheme = 'Bailey & Hallett 2009';
    if (tC >= 0) return liquid(scheme);
    if (si < -0.001) return uncertain(scheme);

    if (tC > -4) {
        return { scheme, broad: 'plate', sub: 'plate' };
    }
    if (tC > -8) {
        return { scheme, broad: 'column', sub: si > 0.25 ? 'needle' : 'column' };
    }
    if (tC > -20) {
        const dendrite = tC <= -12 && tC > -17 && si > 0.15;
        return {
            scheme,
            broad: 'plate',
            sub: dendrite ? 'dendrite' : si > 0.15 ? 'sectored plate' : 'plate',
        };
    }
    if (tC > -40) {
        return {
            scheme,
            broad: 'plate',
            sub: si > 0.15 ? 'polycrystalline plate / side planes' : 'plate',
            transition: tC < -35,
        };
    }
    if (tC > -70) {
        if (si < 0.1) {
            return { scheme, broad: 'equant', sub: 'compact polycrystal' };
        }
        if (si < 0.25) {
            return { scheme, broad: 'column', sub: 'short solid column', transition: tC > -48 };
        }
        return { scheme, broad: 'column', sub: 'bullet rosette', transition: tC > -48 };
    }
    return { scheme, broad: 'column', sub: 'compact polycrystal / short column' };
};

/** Orikasa & Murakami (2015): plate >-20, single bullet -20..-60,
 * column / bullet rosette below -60. No reliable Si information. */
const orikasa = ({ tempC: tC, si }: HabitContext): SchemeHabit => {
    const scheme = 'Orikasa & Murakami 2015';
    if (tC >= 0) return liquid(scheme);
    if (si < -0.001) return uncertain(scheme);

    if (tC > -20) {
        return { scheme, broad: 'plate', sub: 'plate' };
    }
    if (tC > -60) {
        return { scheme, broad: 'column', sub: 'single bullet', transition: tC > -25 };
    }
    return { scheme, broad: 'column', sub: 'column / bullet rosette', transition: tC > -65 };
};

/** Um et al. (2015), non-anvil assumption: columns ubiquitous; plates are
 * mostly an anvil phenomenon. Rosette number maximum around -45 C. */
const um = ({ tempC: tC, si }: HabitContext): SchemeHabit => {
    const scheme = 'Um et al. 2015 (non-anvil)';
    if (tC >= 0) return liquid(scheme);
    if (si < -0.001) return uncertain(scheme);

    if (tC > -20) {
        return { scheme, broad: 'plate', sub: 'plate' };
    }
    if (tC > -55) {
        return {
            scheme,
            broad: 'column',
            sub: 'column (ubiquitous)',
            transition: tC > -50 && tC < -40,
        };
    }
    return { scheme, broad: 'column', sub: 'column (non-anvil; plates minor)' };
};

/** Woods et al. (2018) TTL: no data warmer than -40 C; quasi-spheroids
 * become dominant below about -60 C; -40..-60 is mixed. */
const ttl = ({ tempC: tC, si }: HabitContext): SchemeHabit | null => {
    const scheme = 'TTL cirrus (Woods 2018)';
    if (tC > -40) return null;
    if (si < -0.001) return uncertain(scheme);

    if (tC > -60) {
        return { scheme, broad: 'equant', sub: 'quasi-spheroid (mixed)', transition: true };
    }
    return { scheme, broad: 'equant', sub: 'quasi-spheroid', transition: tC > -65 };
};

export const HABIT_SCHEMES: readonly HabitScheme[] = [
    {
        id: 'nakaya-hallett-mason',
        label: 'Nakaya/Hallett-Mason',
        source: 'Nakaya 1954; Hallett & Mason 1958',
        sourceKind: 'growth-diagram',
        fidelity: 'approximate',
        note: 'Temperature/supersaturation regimes are hand-encoded from the classic diagram.',
        classify: classic,
    },
    {
        id: 'bailey-hallett-2009',
        label: 'Bailey & Hallett 2009',
        source: 'Bailey & Hallett 2009, JAS 66, 2888-2899',
        sourceKind: 'growth-diagram',
        fidelity: 'approximate',
        note: 'Low-temperature habit diagram approximated by temperature and Si thresholds.',
        classify: bailey,
    },
    {
        id: 'orikasa-murakami-2015',
        label: 'Orikasa & Murakami 2015',
        source: 'Orikasa & Murakami 2015, JMSJ 93, 143-155',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Field HYVIS habit frequencies, compressed into broad temperature regimes.',
        classify: orikasa,
    },
    {
        id: 'um-2015-non-anvil',
        label: 'Um et al. 2015 (non-anvil)',
        source: 'Um et al. 2015, ACP 15, 3933-3950',
        sourceKind: 'dimensions-study',
        fidelity: 'unverified',
        note: 'The source reports dimensions/aspect ratios, not a T-based habit decision tree.',
        classify: um,
    },
    {
        id: 'ttl-cirrus-woods-2018',
        label: 'TTL cirrus (Woods 2018)',
        source: 'Woods et al. 2018, JGR Atmos. 123, 6053-6069',
        sourceKind: 'field-observation',
        fidelity: 'derived',
        note: 'Reports quasi-spheroids plus columns, plates, rosettes and budding rosettes; this rule keeps only the quasi-spheroid end.',
        classify: ttl,
    },
];
