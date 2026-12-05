import type { HabitBroad } from './habit';

/** Chinese display names for the broad habit classes. */
const HABIT_LABELS: Record<HabitBroad, string> = {
    plate: '片状',
    column: '柱状',
    // Near-unity aspect-ratio hexagonal prism (not the equant class below).
    prism: '等轴',
    // Quasi-spherical / compact polycrystalline, non-hexagonal-prism shapes.
    equant: '锥晶/球状/紧凑多晶',
    liquid: '液态',
    uncertain: '不确定',
};

export const habitLabel = (broad: HabitBroad | string): string =>
    HABIT_LABELS[broad as HabitBroad] ?? broad;
