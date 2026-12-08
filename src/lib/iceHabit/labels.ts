import { currentLanguage } from '../i18n';
import type { HabitBroad, HabitFamily, HabitForm } from './types';

/** Chinese display names for the broad habit classes. */
const HABIT_LABELS: Record<HabitBroad, string> = {
    plate: '片晶',
    column: '柱晶',
    prism: '棱柱',
    equant: '多晶/准球状',
    liquid: '液态',
    uncertain: '不确定',
};

const HABIT_LABELS_EN: Record<HabitBroad, string> = {
    plate: 'Plate',
    column: 'Column',
    prism: 'Prism',
    equant: 'Polycrystal / quasi-spheroid',
    liquid: 'Liquid',
    uncertain: 'Uncertain',
};

/** Canonical Kikuchi-family names for the next UI stage. */
const FAMILY_LABELS: Record<HabitFamily, string> = {
    column: '柱晶族',
    plane: '片晶族',
    column_plane: '柱-片复合晶族',
    aggregate: '聚合雪晶族',
    rimed: '凇附雪晶族',
    germ: '冰晶胚族',
    irregular: '不规则雪粒族',
    other_solid: '其他固体降水族',
};

const FAMILY_LABELS_EN: Record<HabitFamily, string> = {
    column: 'Column crystals',
    plane: 'Plane crystals',
    column_plane: 'Column + plane',
    aggregate: 'Aggregates',
    rimed: 'Rimed crystals',
    germ: 'Ice-crystal germs',
    irregular: 'Irregular particles',
    other_solid: 'Other solid precipitation',
};

export const habitFamilyLabel = (family: HabitFamily): string =>
    currentLanguage() === 'en' ? FAMILY_LABELS_EN[family] : FAMILY_LABELS[family];

/** Canonical Kikuchi-form names for the next UI stage. */
const FORM_LABELS: Record<HabitForm, string> = {
    column: '柱晶',
    needle: '针晶',
    sheath: '鞘晶',
    solid_column: '实心柱',
    hollow_column: '空心柱',
    long_column: '长柱晶',
    pyramid: '锥晶',
    bullet: '子弹晶',
    bullet_rosette: '子弹晶簇',
    plate: '板晶',
    thick_plate: '厚板晶',
    skeletal_plate: '骨架板晶',
    sector: '扇形片晶',
    broad_branch: '宽枝晶',
    stellar: '星状晶',
    dendrite: '枝晶',
    fern: '蕨状枝晶',
    composite_plane: '复合片晶',
    capped_column: '帽柱',
    crossed_plate: '交叉板',
    gohei_twin: '五平 twin（御币型）',
    spearhead: '矛头晶',
    seagull: '海鸥晶',
    polyhedral: '多面体冰晶',
    polycrystal: '多晶冰晶',
    quasi_spheroid: '准球状冰晶',
    trigonal: '三角晶',
    irregular: '不规则冰晶',
    broken: '破碎冰晶',
    graupel: '霰',
    hail: '冰雹',
};

const FORM_LABELS_EN: Record<HabitForm, string> = {
    column: 'Column',
    needle: 'Needle',
    sheath: 'Sheath',
    solid_column: 'Solid column',
    hollow_column: 'Hollow column',
    long_column: 'Long column',
    pyramid: 'Pyramid',
    bullet: 'Bullet',
    bullet_rosette: 'Bullet rosette',
    plate: 'Plate',
    thick_plate: 'Thick plate',
    skeletal_plate: 'Skeletal plate',
    sector: 'Sector',
    broad_branch: 'Broad branch',
    stellar: 'Stellar',
    dendrite: 'Dendrite',
    fern: 'Fern',
    composite_plane: 'Composite plane',
    capped_column: 'Capped column',
    crossed_plate: 'Crossed plate',
    gohei_twin: 'Gohei twin',
    spearhead: 'Spearhead',
    seagull: 'Seagull',
    polyhedral: 'Polyhedral',
    polycrystal: 'Polycrystalline',
    quasi_spheroid: 'Quasi-spheroid',
    trigonal: 'Trigonal crystal',
    irregular: 'Irregular',
    broken: 'Broken',
    graupel: 'Graupel',
    hail: 'Hailstone',
};

export const habitFormLabel = (form: HabitForm): string =>
    currentLanguage() === 'en' ? FORM_LABELS_EN[form] : FORM_LABELS[form];

export const habitLabel = (broad: HabitBroad | string): string =>
    currentLanguage() === 'en'
        ? (HABIT_LABELS_EN[broad as HabitBroad] ?? String(broad))
        : (HABIT_LABELS[broad as HabitBroad] ?? String(broad));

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

const HABIT_SUB_LABELS_EN: Record<string, string> = {
    liquid: 'liquid',
    plate: 'plate',
    column: 'column',
    'thin / dendritic plate': 'thin / dendritic plate',
    'thick plate': 'thick plate',
    needle: 'needle',
    'hollow column': 'hollow column',
    'solid column': 'solid column',
    'sectored plate': 'sectored plate',
    dendrite: 'dendrite',
    'hollow prism': 'hollow prism',
    'solid prism': 'solid prism',
    'polycrystalline plate / side planes': 'polycrystalline plate / side planes',
    'compact polycrystal': 'compact polycrystal',
    'compact polycrystal / short column': 'compact polycrystal / short column',
    'short solid column': 'short solid column',
    'bullet rosette': 'bullet rosette',
    'single bullet': 'single bullet',
    'column / bullet rosette': 'column / bullet rosette',
    'column (ubiquitous)': 'column (ubiquitous)',
    'column (non-anvil; plates minor)': 'column (non-anvil; plates minor)',
    'quasi-spheroid': 'quasi-spheroid',
    'quasi-spheroid (mixed)': 'quasi-spheroid (mixed)',
    'beyond classic diagram (< -40 °C)': 'beyond classic diagram (< -40 °C)',
    'sublimating / no growth': 'sublimating / no growth',
};

export const habitSubLabel = (sub: string): string =>
    currentLanguage() === 'en' ? (HABIT_SUB_LABELS_EN[sub] ?? sub) : (HABIT_SUB_LABELS[sub] ?? sub);
