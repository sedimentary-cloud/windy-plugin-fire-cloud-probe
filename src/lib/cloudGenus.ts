/** Display labels for the cloud-genus classes used by the plugin. */
const CLOUD_GENUS_NAMES: Record<string, string> = {
    Ac: '高积云',
    As: '高层云',
    Ci: '卷云',
    Cs: '卷层云',
    DD: '钻石尘',
    Ns: '雨层云',
    Sc: '层积云',
    St: '层云',
    Cc: '卷积云',
    Cb: '积雨云',
    Cu: '积云',
};

/** e.g. Sc -> 层积云（Sc）; unknown classes stay explicit. */
export const cloudGenusLabel = (genus: string): string => {
    const key = genus.trim();
    const name = CLOUD_GENUS_NAMES[key];
    return name ? `${name}（${key}）` : `未知（${key || '—'}）`;
};
