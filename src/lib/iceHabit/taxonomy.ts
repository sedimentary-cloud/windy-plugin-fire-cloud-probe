/**
 * Reference taxonomy and the mapping from the current growth schemes to it.
 *
 * The backbone is Kikuchi et al. (2013), Atmospheric Research 132-133,
 * 460-472, doi:10.1016/j.atmosres.2013.06.006:
 *   general level:       8 categories
 *   intermediate level: 39 categories
 *   elementary level:  121 categories
 *
 * The model can only diagnose growth forms from temperature/humidity. It
 * must not claim aggregation, riming, graupel, hail, breakage or orientation.
 */

import type { HabitBroad, HabitFamily, HabitForm, SchemeHabit } from './types';

export interface KikuchiGeneralCategory {
    code: string;
    name: string;
    nameZh: string;
    family: HabitFamily;
}

export interface KikuchiIntermediateCategory {
    code: string;
    name: string;
    nameZh: string;
    family: HabitFamily;
}

export const KIKUCHI_GENERAL: readonly KikuchiGeneralCategory[] = [
    { code: 'C', name: 'Column crystal group', nameZh: '柱晶族', family: 'column' },
    { code: 'P', name: 'Plane crystal group', nameZh: '片晶族', family: 'plane' },
    {
        code: 'CP',
        name: 'Combination of column and plane crystals group',
        nameZh: '柱-片复合晶族',
        family: 'column_plane',
    },
    { code: 'A', name: 'Aggregation of snow crystals group', nameZh: '聚合雪晶族', family: 'aggregate' },
    { code: 'R', name: 'Rimed snow crystal group', nameZh: '凇附雪晶族', family: 'rimed' },
    { code: 'G', name: 'Germ of ice crystal group', nameZh: '冰晶胚族', family: 'germ' },
    { code: 'I', name: 'Irregular snow particle group', nameZh: '不规则雪粒族', family: 'irregular' },
    {
        code: 'H',
        name: 'Other solid precipitation group',
        nameZh: '其他固体降水族',
        family: 'other_solid',
    },
];

export const KIKUCHI_INTERMEDIATE: readonly KikuchiIntermediateCategory[] = [
    { code: 'C1', name: 'Needle-type crystal', nameZh: '针晶型', family: 'column' },
    { code: 'C2', name: 'Sheath-type crystal', nameZh: '鞘晶型', family: 'column' },
    { code: 'C3', name: 'Column-type crystal', nameZh: '柱晶型', family: 'column' },
    { code: 'C4', name: 'Bullet-type crystal', nameZh: '子弹晶型', family: 'column' },
    { code: 'P1', name: 'Plate-type crystal', nameZh: '板晶型', family: 'plane' },
    { code: 'P2', name: 'Sector-type crystal', nameZh: '扇晶型', family: 'plane' },
    { code: 'P3', name: 'Dendrite-type crystal', nameZh: '枝晶型', family: 'plane' },
    { code: 'P4', name: 'Composite plane-type crystal', nameZh: '复合片晶型', family: 'plane' },
    {
        code: 'P5',
        name: 'Separated and multiple dendrite-type crystal',
        nameZh: '分离/多枝晶型',
        family: 'plane',
    },
    {
        code: 'P6',
        name: 'Spatial assemblage of plane-type crystal',
        nameZh: '空间片晶组合',
        family: 'plane',
    },
    {
        code: 'P7',
        name: 'Radiating assemblage of plane-type crystal',
        nameZh: '辐射状片晶组合',
        family: 'plane',
    },
    { code: 'P8', name: 'Asymmetrical plane-type crystal', nameZh: '非对称片晶型', family: 'plane' },
    {
        code: 'CP1',
        name: 'Column with plane-type crystals (capped column)',
        nameZh: '帽柱',
        family: 'column_plane',
    },
    {
        code: 'CP2',
        name: 'Combination of bullets with plane-type crystal',
        nameZh: '子弹-片晶复合',
        family: 'column_plane',
    },
    {
        code: 'CP3',
        name: 'Plane crystals with column-type crystal',
        nameZh: '片晶-柱晶复合',
        family: 'column_plane',
    },
    { code: 'CP4', name: 'Crossed plate-type crystal', nameZh: '交叉板', family: 'column_plane' },
    {
        code: 'CP5',
        name: 'Irregular combination of column- and plane-type crystals',
        nameZh: '不规则柱片组合',
        family: 'column_plane',
    },
    { code: 'CP6', name: 'Skeletal-type crystal', nameZh: '骨架型', family: 'column_plane' },
    { code: 'CP7', name: 'Gohei twin-type crystal', nameZh: '五平 twin（御币型）', family: 'column_plane' },
    { code: 'CP8', name: 'Spearhead-type crystal', nameZh: '矛头型', family: 'column_plane' },
    { code: 'CP9', name: 'Seagull-type crystal', nameZh: '海鸥型', family: 'column_plane' },
    {
        code: 'A1',
        name: 'Aggregation of column-type crystals',
        nameZh: '柱晶聚合体',
        family: 'aggregate',
    },
    {
        code: 'A2',
        name: 'Aggregation of plane-type crystals',
        nameZh: '片晶聚合体',
        family: 'aggregate',
    },
    {
        code: 'A3',
        name: 'Aggregation of combinations of columns, planes and crossed plates',
        nameZh: '柱片混合聚合体',
        family: 'aggregate',
    },
    { code: 'R1', name: 'Rimed crystal', nameZh: '凇附晶', family: 'rimed' },
    { code: 'R2', name: 'Densely rimed crystal', nameZh: '重凇附晶', family: 'rimed' },
    { code: 'R3', name: 'Graupel-like snow', nameZh: '霰状雪', family: 'rimed' },
    { code: 'R4', name: 'Graupel', nameZh: '霰', family: 'rimed' },
    { code: 'G1', name: 'Column-type ice crystal', nameZh: '柱状冰晶', family: 'germ' },
    { code: 'G2', name: 'Plane-type ice crystal', nameZh: '片状冰晶', family: 'germ' },
    { code: 'G3', name: 'Polyhedral-type ice crystal', nameZh: '多面体冰晶', family: 'germ' },
    { code: 'G4', name: 'Polycrystalline-type ice crystal', nameZh: '多晶冰晶', family: 'germ' },
    { code: 'I1', name: 'Ice particle', nameZh: '冰粒', family: 'irregular' },
    { code: 'I2', name: 'Rimed snow particle', nameZh: '凇附雪粒', family: 'irregular' },
    { code: 'I3', name: 'Broken snow particle', nameZh: '破碎雪粒', family: 'irregular' },
    {
        code: 'H1',
        name: 'Frozen hydrometeor particle',
        nameZh: '冻结水凝物',
        family: 'other_solid',
    },
    { code: 'H2', name: 'Sleet particle', nameZh: '雨夹雪', family: 'other_solid' },
    { code: 'H3', name: 'Ice pellet', nameZh: '冰丸', family: 'other_solid' },
    { code: 'H4', name: 'Hailstone', nameZh: '冰雹', family: 'other_solid' },
];

/** The elementary level is not duplicated here; only its published count is fixed. */
export const KIKUCHI_ELEMENTARY_COUNT = 121;

const FAMILY_BY_FORM: Record<HabitForm, HabitFamily> = {
    column: 'column',
    needle: 'column',
    sheath: 'column',
    solid_column: 'column',
    hollow_column: 'column',
    long_column: 'column',
    pyramid: 'column',
    bullet: 'column',
    bullet_rosette: 'column',
    plate: 'plane',
    thick_plate: 'plane',
    skeletal_plate: 'plane',
    sector: 'plane',
    broad_branch: 'plane',
    stellar: 'plane',
    dendrite: 'plane',
    fern: 'plane',
    composite_plane: 'plane',
    capped_column: 'column_plane',
    crossed_plate: 'column_plane',
    gohei_twin: 'column_plane',
    spearhead: 'column_plane',
    seagull: 'column_plane',
    polyhedral: 'germ',
    polycrystal: 'germ',
    quasi_spheroid: 'germ',
    trigonal: 'plane',
    irregular: 'irregular',
    broken: 'irregular',
    graupel: 'rimed',
    hail: 'other_solid',
};

/** Map the current schemes' English sub-labels to canonical forms. */
const FORM_BY_SUB: Record<string, HabitForm> = {
    plate: 'plate',
    'thick plate': 'thick_plate',
    'thin / dendritic plate': 'dendrite',
    'sectored plate': 'sector',
    'polycrystalline plate / side planes': 'polycrystal',
    dendrite: 'dendrite',
    column: 'column',
    needle: 'needle',
    'hollow column': 'hollow_column',
    'solid column': 'solid_column',
    'short solid column': 'solid_column',
    'long solid column': 'long_column',
    'hollow prism': 'hollow_column',
    'solid prism': 'solid_column',
    pyramid: 'pyramid',
    'single bullet': 'bullet',
    'bullet rosette': 'bullet_rosette',
    'column / bullet rosette': 'bullet_rosette',
    'column (ubiquitous)': 'column',
    'column (non-anvil; plates minor)': 'column',
    'compact polycrystal': 'polycrystal',
    'compact polycrystal / short column': 'polycrystal',
    'quasi-spheroid': 'quasi_spheroid',
    'quasi-spheroid (mixed)': 'quasi_spheroid',
};

export interface ResolvedHabitShape {
    family: HabitFamily | null;
    form: HabitForm | null;
}

/**
 * Resolve a scheme result into the canonical taxonomy.
 * Liquid and uncertain are states, not morphologies: they deliberately map
 * to a null family/form.
 */
export const resolveHabitShape = (habit: Pick<SchemeHabit, 'broad' | 'sub'>): ResolvedHabitShape => {
    if (habit.broad === 'liquid' || habit.broad === 'uncertain') {
        return { family: null, form: null };
    }
    const form = FORM_BY_SUB[habit.sub];
    if (form) return { family: FAMILY_BY_FORM[form], form };
    // Keep legacy broad labels usable until UI migrates to Form.
    const fallback: Partial<Record<HabitBroad, HabitForm>> = {
        plate: 'plate',
        column: 'column',
        prism: 'solid_column',
        equant: 'polycrystal',
    };
    const fallbackForm = fallback[habit.broad];
    return fallbackForm
        ? { family: FAMILY_BY_FORM[fallbackForm], form: fallbackForm }
        : { family: null, form: null };
};

export const familyForForm = (form: HabitForm): HabitFamily => FAMILY_BY_FORM[form];

export const formToKikuchi = (form: HabitForm): string => {
    const code: Partial<Record<HabitForm, string>> = {
        column: 'C3',
        needle: 'C1',
        sheath: 'C2',
        solid_column: 'C3a',
        hollow_column: 'C3b',
        long_column: 'C3d',
        pyramid: 'C4a',
        bullet: 'C4b',
        bullet_rosette: 'C4d',
        plate: 'P1a',
        thick_plate: 'P1b',
        skeletal_plate: 'P1c',
        sector: 'P2a',
        broad_branch: 'P2b',
        stellar: 'P3a',
        dendrite: 'P3b',
        fern: 'P3c',
        composite_plane: 'P4',
        capped_column: 'CP1',
        crossed_plate: 'CP4',
        gohei_twin: 'CP7',
        spearhead: 'CP8',
        seagull: 'CP9',
        polyhedral: 'G3',
        polycrystal: 'G4',
        quasi_spheroid: 'G4',
        trigonal: 'G2b',
        irregular: 'I1',
        broken: 'I3',
        graupel: 'R4',
        hail: 'H4',
    };
    return code[form] ?? '';
};

/** Canonical tie-break order for forms inside one family. */
export const HABIT_FORM_ORDER: HabitForm[] = [
    'needle',
    'sheath',
    'solid_column',
    'hollow_column',
    'long_column',
    'column',
    'pyramid',
    'bullet',
    'bullet_rosette',
    'plate',
    'thick_plate',
    'skeletal_plate',
    'sector',
    'broad_branch',
    'stellar',
    'dendrite',
    'fern',
    'composite_plane',
    'capped_column',
    'crossed_plate',
    'gohei_twin',
    'spearhead',
    'seagull',
    'polyhedral',
    'polycrystal',
    'quasi_spheroid',
    'trigonal',
    'irregular',
    'broken',
    'graupel',
    'hail',
];
