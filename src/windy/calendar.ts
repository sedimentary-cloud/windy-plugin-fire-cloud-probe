/**
 * Windy calendar range + tier label, kept pure so the fallback/clamp rules can
 * be tested without the Windy page globals.
 */

export interface CalendarLike {
    start?: number;
    end?: number;
    premiumStart?: number | null;
}

export interface CalendarResolution {
    min: number;
    max: number;
    tierLabel: string;
    hasCalendar: boolean;
}

const DAY_MS = 86_400_000;

export const selectCalendar = (
    table: Record<string, { calendar?: CalendarLike }> | undefined,
    model: string,
    product: string,
): CalendarLike | undefined => table?.[model]?.calendar ?? table?.[product]?.calendar;

export const resolveCalendar = (options: {
    calendar: CalendarLike | undefined;
    premium: boolean;
    loggedIn: boolean;
    now: number;
}): CalendarResolution => {
    const { calendar, premium, loggedIn, now } = options;
    const start = Number(calendar?.start);
    const end = Number(calendar?.end);
    const premiumStart = Number(calendar?.premiumStart);

    let min = Number.isFinite(start) ? start : now;
    let max = Number.isFinite(end) ? end : now + 10 * DAY_MS;
    if (!premium && Number.isFinite(premiumStart) && premiumStart > 0) {
        max = Math.min(max, premiumStart);
    }
    if (max < min) max = min;

    const tier = premium ? 'premium' : loggedIn ? 'free account' : 'guest';
    const tierLabel = calendar ? tier : `${tier} · calendar fallback`;

    return { min, max, tierLabel, hasCalendar: !!calendar };
};
