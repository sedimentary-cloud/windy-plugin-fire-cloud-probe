/**
 * Lightweight UI localisation. The source language is Chinese; English
 * translations are keyed by the Chinese source string so legacy call sites
 * remain easy to migrate. The help document intentionally stays Chinese.
 */

import { derived, get, writable } from 'svelte/store';

export type Language = 'zh' | 'en';

const STORAGE_KEY = 'fire-cloud-probe-language';

const detectLanguage = (): Language => {
    // Node 22 exposes a navigator object; only a real browser window should
    // drive UI language. Tests and non-browser builds stay Chinese.
    if (typeof window === 'undefined') return 'zh';
    try {
        const forced = new URLSearchParams(window.location.search).get('lang');
        if (forced === 'zh' || forced === 'en') return forced;
    } catch {
        // Ignore malformed URLs in embedded contexts.
    }
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === 'zh' || stored === 'en') return stored;
    } catch {
        // Storage can be unavailable in private/embedded contexts.
    }
    if (typeof navigator === 'undefined') return 'zh';
    const candidate = navigator.language || navigator.languages?.[0] || '';
    return candidate.toLowerCase().startsWith('zh') ? 'zh' : candidate ? 'en' : 'zh';
};

export const language = writable<Language>(detectLanguage());
export const locale = derived(language, lang => (lang === 'zh' ? 'zh-CN' : 'en-US'));

export const currentLanguage = (): Language => get(language);
export const currentLocale = (): string => get(locale);

export const setLanguage = (lang: Language): void => {
    language.set(lang);
    try {
        window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
        // Persisting is best-effort.
    }
};

const EN: Record<string, string> = {
    '火烧云探针 - sunsetbot': 'Fire Cloud Probe - sunsetbot',
    '分享卡片': 'Share card',
    '生成中…': 'Creating…',
    '已生成': 'Saved',
    '共存：{forms}': 'Also: {forms}',
    '{genus} · {forms} · {low}–{high} m AGL · 在该层中检测到 {p}%': '{genus} · {forms} · {low}–{high} m AGL · {p}% detected in this layer',
    '失败': 'Failed',
    '地点': 'Location',
    '有效时间': 'Valid time',
    '选中距离': 'Selected distance',
    '大气截面 · 21 点探空': 'Cross-section · 21 soundings',
    '大气截面与光谱': 'Cross-section and spectrum',
    '云层列表': 'Cloud layers',
    '火烧云探针': 'Fire Cloud Probe',
    '数据与显示': 'Data & display',
    '云光学参数': 'Cloud optics',
    '大气截面': 'Atmospheric cross-section',
    '探空与指标': 'Sounding & indices',
    '光路详情': 'Ray details',
    '时间与太阳': 'Time & sun',
    '气溶胶': 'Aerosol',
    '方位角': 'Azimuth',
    '数据': 'Data',
    '参数': 'Parameters',
    '编辑参数': 'Edit parameters',
    '收起参数': 'Hide parameters',
    '显示': 'Display',
    '模式': 'Model',
    '变量': 'Variable',
    '风羽': 'Barbs',
    '温度 °C': 'Temperature °C',
    '相对湿度 %': 'Relative humidity %',
    '云量 %': 'Cloud cover %',
    '截面内': 'In section',
    '真实方向': 'True direction',
    '显示图层': 'Display layers',
    '云': 'Clouds',
    '火烧云光路': 'Fire-cloud rays',
    '时间': 'Time',
    '太阳': 'Sun',
    '日出': 'Sunrise',
    '日落': 'Sunset',
    '无日出': 'No sunrise',
    '无日落': 'No sunset',
    '极昼': 'Polar day',
    '极夜': 'Polar night',
    '语言': 'Language',
    '关闭插件': 'Close plugin',
    '手动 AOD550': 'Manual AOD550',
    '自动 H 开启时 AOD 锁定；关闭自动后可手动修改':
        'AOD is locked while auto H is on; turn auto off to edit it',
    '标高 H': 'Scale H',
    '自动': 'Auto',
    '0 = 北 · 90 = 东': '0 = N · 90 = E',
    '云重叠 L(T)': 'Cloud overlap L(T)',
    '相态 κ(T)': 'Phase κ(T)',
    '相关长度（km），按局地温度线性插值。\n        默认 Lh 从冷端 80 km 变到暖端 10 km，Lv = 2 km；编辑行即可改变温度依赖。':
        'Correlation lengths in km, interpolated linearly with local temperature.\n        Default Lh goes from 80 km at the cold end to 10 km at the warm end; Lv = 2 km. Edit a row to change the temperature dependence.',
    '云内路径的有效消光系数，温度控制点之间线性插值。\n        低温低 κ 让深卷云在 100% 云量下仍然可见。':
        'Effective extinction per unit cloud path, interpolated linearly between temperature control points.\n        Low κ at cold temperatures keeps deep cirrus visible even at 100 % cloud cover.',
    '个控制点 · Lh / Lv': 'control points · Lh / Lv',
    '+ 控制点': '+ Control point',
    '重置': 'Reset',
    '已选': 'Selected',
    '已选中': 'Selected',
    '未识别到云层': 'No cloud layers detected',
    '当前 0 km 探空没有满足云带阈值的层':
        'The 0 km sounding has no layers above the cloud-detection threshold.',
    '追踪': 'Track',
    '选择该层': 'Select this layer',
    '检测到的主要冰晶形态': 'Detected ice habits',
    '混合相': 'Mixed phase',
    '霞光时间序列': 'Twilight series',
    '霞光光路序列': 'Glow ray series',
    '光谱序列': 'Spectral series',
    '黑体辐射温度': 'Blackbody radiation temperature',
    '超出拟合范围': 'Outside fit range',
    'G band · 太阳 CH 吸收': 'G band · solar CH absorption',
    'Hβ · 太阳氢吸收': 'Hβ · solar hydrogen absorption',
    'Mg b · 太阳镁吸收': 'Mg b · solar magnesium absorption',
    'Na D · 太阳钠吸收': 'Na D · solar sodium absorption',
    'Hα · 太阳氢吸收': 'Hα · solar hydrogen absorption',
    '紫蓝端连续谱': 'Violet-blue continuum',
    'O₃ Chappuis 吸收带': 'O₃ Chappuis absorption band',
    '红端连续谱': 'Red continuum',
    '绝对强度': 'Absolute intensity',
    '相对入射': 'Relative to incident',
    '光谱纵轴': 'Spectral y-axis',
    '光谱序列折线图': 'Spectral series line chart',
    '高度角': 'Elevation angle',
    '光路 {elev}°': 'Ray {elev}°',
    '高度角 {elev}° · 顶点 {vertex} km · τa {tau}':
        'Elevation {elev}° · vertex {vertex} km · τa {tau}',
    '被遮挡': 'Blocked',
    '云底光谱': 'Cloud-base spectrum',
    '纯太阳': 'Pure sun',
    '天空': 'Sky',
    '霾 ↓': 'Haze ↓',
    '已复制': 'Copied',
    '手动光路': 'Manual ray',
    '云底光': 'Cloud-base light',
    '光路被地形遮挡': 'Ray blocked by terrain',
    '云量': 'Cloud',
    '云底': 'Base',
    '云顶': 'Top',
    '厚度': 'Thick',
    '不稳定': 'Unstable',
    '纬度': 'Latitude',
    '经度': 'Longitude',
    '距离': 'Distance',
    '高度': 'Height',
    '地面': 'Ground',
    '风（原始）': 'Wind (raw)',
    '地下': 'Below ground',
    '加载中…': 'Loading…',
    '北': 'N',
    '东': 'E',
    '南': 'S',
    '西': 'W',
    '点击轨迹查看 · 拖动 C 移动风暴移动':
        'Click the trace to inspect · drag C to move storm motion',
    '气块': 'Parcel',
    '清除': 'Clear',
    '指数与参数': 'Indices & parameters',
    '层结与湿度': 'Stratification & moisture',
    '地面气压': 'Surface pressure',
    '风与切变': 'Wind & shear',
    '0–1 km 切变': '0–1 km shear',
    '0–6 km 切变': '0–6 km shear',
    '风暴移动': 'Storm motion',
    '临界角': 'Critical angle',
    '重置风暴移动（Bunkers）': 'Reset storm motion (Bunkers)',
    'Skew-T 图': 'Skew-T diagram',
    '正在原子更新 — 保留上一份截面…':
        'Updating atomically — keeping the previous section…',
    '点击地图设置起点': 'Click the map to set the origin',
    '所选时间超出 Windy 日历范围': 'Selected time is outside the Windy calendar range',
    'Windy 拒绝了该时间戳': 'Windy rejected that timestamp',
    '日出/日落时间被限制到 Windy 日历边界':
        'Sunrise/sunset time was clamped to the Windy calendar boundary',
    'Windy 拒绝了日出/日落时间戳': 'Windy rejected the sunrise/sunset timestamp',
    '地图中心不可用': 'Map center is unavailable',
    'AOD550 默认来自 Open-Meteo（截面起点、最近小时）；手动修改后固定':
        'AOD550 defaults to Open-Meteo (section origin, nearest hour); manual edits are kept',
    'H 由 0–3 km 平均干稳定度自动估计；点击切换手动':
        'H is estimated from the mean dry stability in 0–3 km; click to switch to manual',
    '手动 H；点击恢复自动估计': 'Manual H; click to restore auto estimation',
    '550 nm 气溶胶光学厚度': '550 nm aerosol optical depth',
    '气溶胶标高，单位 km': 'Aerosol scale height in km',
    '云重叠温度控制点 {n}': 'Cloud-overlap temperature point {n}',
    '水平相关长度控制点 {n}': 'Horizontal correlation length point {n}',
    '垂直相关长度控制点 {n}': 'Vertical correlation length point {n}',
    '删除云重叠控制点 {n}': 'Delete cloud-overlap point {n}',
    '相态温度控制点 {n}': 'Phase temperature point {n}',
    '相态消光控制点 {n}': 'Phase extinction point {n}',
    '删除相态控制点 {n}': 'Delete phase point {n}',
    '调色盘格 {hex}': 'Palette cell {hex}',
    '云量 {genus}，云量 {cloud}%，{state}': '{genus}, cloud cover {cloud}%, {state}',
    '日出 {date} {jump} · 太阳方位角 {azimuth}°':
        'Sunrise {date} {jump} · solar azimuth {azimuth}°',
    '日落 {date} {jump} · 太阳方位角 {azimuth}°':
        'Sunset {date} {jump} · solar azimuth {azimuth}°',
    '自定义气块 @ {p} hPa · {t}°C': 'Custom parcel @ {p} hPa · {t}°C',
    '地面 T {t}°C · Td {td}°C · RH {rh}%':
        'Surface T {t}°C · Td {td}°C · RH {rh}%',
    'T 取自点击位置；湿度取环境 Td。混合比线终止于 LCL（{p} hPa）。':
        'T is taken from the clicked point; humidity uses the environmental Td. The mixing-ratio line ends at the LCL ({p} hPa).',
    'Tw（灰虚线） · 风羽 4/2/20 m/s（CMA）':
        'Tw (gray dashed) · barbs 4/2/20 m/s (CMA)',
    '0 km 太阳高度角 {elev}° · 顶点 {vertex} km':
        '0 km solar elevation {elev}° · vertex {vertex} km',
    '0 km 太阳高度角 {elev}°': '0 km solar elevation {elev}°',
    '顶点 {vertex} km': 'Vertex {vertex} km',
    '太阳 {sun}% · 天空 {sky}% · 霾 {haze}% · {hex} · 点击复制':
        'Sun {sun}% · sky {sky}% · haze {haze}% · {hex} · click to copy',
    '太阳 {sun}%': 'Sun {sun}%',
    '天空 {sky}%': 'Sky {sky}%',
    '霾 {haze}%': 'Haze {haze}%',
    '在该层中检测到 {p}%': 'detected in {p}% of this layer',
    '{genus} · {low}–{high} m AGL · 在该层中检测到 {p}%':
        '{genus} · {low}–{high} m AGL · detected in {p}% of this layer',
    '风来自 {dir}°': 'Wind from {dir}°',
    '火烧云调色盘 · 太阳 ↔ 天空': 'Fire-cloud palette · sun ↔ sky',
    '天空 {level}%': 'Sky {level}%',
    '云量 {value}%': 'Cloud {value}%',
    '{genus}，云量 {cloud}%，{state}': '{genus}, cloud cover {cloud}%, {state}',
    '{label} 冰晶': '{label} ice crystal',
    '{n} 个采样点全部失败或没有返回探空。':
        'All {n} sample points failed or returned no sounding.',
    '{time} · 0 km 太阳高度角 {elev}° · 顶点 {vertex} km · τa {tau}':
        '{time} · 0 km solar elevation {elev}° · vertex {vertex} km · τa {tau}',
    '· {ok}/{total} 成功 · {ms} ms · 缓存 {hits}/{total} · {failed} 失败':
        '· {ok}/{total} ok · {ms} ms · cache {hits}/{total} · {failed} failed',
    '、': ', ',
    '个控制点': 'control points',
    '云内路径的有效消光系数，温度控制点之间线性插值。':
        'Effective extinction per unit cloud path, linearly interpolated between temperature control points.',
    '低温低 κ 让深卷云在 100% 云量下仍然可见。':
        'Low κ at cold temperatures keeps deep cirrus visible even at 100 % cloud cover.',
    '显示或隐藏 {kind} 气块曲线': 'Show or hide the {kind} parcel curve',
    '相关长度（km），按局地温度线性插值。':
        'Correlation lengths in km, linearly interpolated with local temperature.',
    '风羽投影': 'Barb projection',
    '默认 Lh 从冷端 80 km 变到暖端 10 km，Lv = 2 km；编辑行即可改变温度依赖。':
        'Default Lh goes from 80 km at the cold end to 10 km at the warm end; Lv = 2 km. Edit a row to change the temperature dependence.',
    '（混合相）': '(mixed phase)',
    '（{subs}）': '({subs})',
};

const replace = (text: string, vars?: Record<string, string | number>): string => {
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (match, key: string) =>
        Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
    );
};

/** Translate explicitly for a language (also used by tests). */
export const translate = (
    source: string,
    target: Language,
    vars?: Record<string, string | number>,
): string => {
    const translated = target === 'en' ? (EN[source] ?? source) : source;
    return replace(translated, vars);
};

/** Translate a Chinese UI source string to the active UI language. */
export const t = (source: string, vars?: Record<string, string | number>): string =>
    translate(source, currentLanguage(), vars);
