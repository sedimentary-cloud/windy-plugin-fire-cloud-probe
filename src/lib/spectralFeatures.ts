/**
 * Human-readable identities for the 400–700 nm cloud-base spectrum.
 * Narrow solar Fraunhofer features take precedence over the broad ozone band.
 * Labels are translation keys, not display strings.
 */
export interface SpectralFeature {
    label: string;
    kind: 'line' | 'band' | 'continuum';
}

const NARROW: Array<{ min: number; max: number; label: string; kind: 'line' }> = [
    { min: 425, max: 435, label: 'G band · 太阳 CH 吸收', kind: 'line' },
    { min: 482, max: 490, label: 'Hβ · 太阳氢吸收', kind: 'line' },
    { min: 514, max: 520, label: 'Mg b · 太阳镁吸收', kind: 'line' },
    { min: 585, max: 593, label: 'Na D · 太阳钠吸收', kind: 'line' },
    { min: 652, max: 660, label: 'Hα · 太阳氢吸收', kind: 'line' },
];

export const spectralFeatureAt = (nm: number): SpectralFeature | null => {
    const line = NARROW.find(feature => nm >= feature.min && nm <= feature.max);
    if (line) return { label: line.label, kind: line.kind };

    if (nm >= 400 && nm < 450) {
        return { label: '紫蓝端连续谱', kind: 'continuum' };
    }
    if (nm >= 450 && nm <= 680) {
        return { label: 'O₃ Chappuis 吸收带', kind: 'band' };
    }
    if (nm > 680 && nm <= 700) {
        return { label: '红端连续谱', kind: 'continuum' };
    }
    return null;
};
