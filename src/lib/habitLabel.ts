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

/** Chinese display names for scheme-level habit sub-types. */
const HABIT_SUB_LABELS: Record<string, string> = {
    liquid: '液态',
    plate: '片状',
    column: '柱状',
    'thin / dendritic plate': '薄片/树枝状片晶',
    'thick plate': '厚片晶',
    needle: '针状',
    'hollow column': '空心柱',
    'solid column': '实心柱',
    'sectored plate': '扇形片晶',
    dendrite: '树枝状片晶',
    'hollow prism': '空心棱柱',
    'solid prism': '实心棱柱',
    'polycrystalline plate / side planes': '多晶片/侧平面',
    'compact polycrystal': '紧凑多晶',
    'compact polycrystal / short column': '紧凑多晶/短柱',
    'short solid column': '短实心柱',
    'bullet rosette': '子弹晶簇',
    'single bullet': '单子弹晶',
    'column / bullet rosette': '柱状/子弹晶簇',
    'column (ubiquitous)': '常见柱状',
    'column (non-anvil; plates minor)': '非砧状柱状，少量片晶',
    'quasi-spheroid': '准球状',
    'quasi-spheroid (mixed)': '混合相准球状',
    'beyond classic diagram (< -40 °C)': '经典图外，< −40°C',
    'sublimating / no growth': '升华/不增长',
};

export const habitSubLabel = (sub: string): string => HABIT_SUB_LABELS[sub] ?? sub;
