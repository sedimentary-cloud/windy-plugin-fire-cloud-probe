/**
 * Multi-scheme ice-crystal habit assessment.
 *
 * There is no single accepted habit temperature threshold. Instead of
 * hard-coding one diagram, run several literature directions and show the
 * *set* of plausible habits. These are rule approximations, not digitized
 * polygons. Lawson et al. (2006) is deliberately NOT a per-particle scheme:
 * its 40/55/80 % numbers are mass fractions, not number fractions.
 */

import { satVapourPressureHpa, satVapourPressureIce } from './thermo';

export type HabitBroad = 'plate' | 'column' | 'prism' | 'equant' | 'liquid' | 'uncertain';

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
const classic = (tC: number, si: number): SchemeHabit => {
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
const bailey = (tC: number, si: number): SchemeHabit => {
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
const orikasa = (tC: number, si: number): SchemeHabit => {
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
const um = (tC: number, si: number): SchemeHabit => {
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
const ttl = (tC: number, si: number): SchemeHabit | null => {
    const scheme = 'TTL cirrus (Woods 2018)';
    if (tC > -40) return null;
    if (si < -0.001) return uncertain(scheme);

    if (tC > -60) {
        return { scheme, broad: 'equant', sub: 'quasi-spheroid (mixed)', transition: true };
    }
    return { scheme, broad: 'equant', sub: 'quasi-spheroid', transition: tC > -65 };
};

const SCHEMES: Array<(tC: number, si: number) => SchemeHabit | null> = [
    classic,
    bailey,
    orikasa,
    um,
    ttl,
];

const ORDER: HabitBroad[] = ['plate', 'column', 'prism', 'equant', 'liquid', 'uncertain'];

/** Shared display/deduplication order for broad habit categories. */
export const HABIT_ORDER: HabitBroad[] = ORDER;

export const habitSet = (tC: number, si: number): HabitSet => {
    const results = SCHEMES.map(fn => fn(tC, si)).filter(
        (result): result is SchemeHabit => result !== null,
    );
    const map = new Map<HabitBroad, HabitGroup>();

    for (const result of results) {
        const group = map.get(result.broad) ?? {
            broad: result.broad,
            subs: [],
            schemes: [],
        };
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

    return { groups, display, transition, disagreement };
};
