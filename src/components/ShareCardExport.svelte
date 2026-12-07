<script lang="ts">
    import CrossSectionCanvas from './CrossSectionCanvas.svelte';
    import CloudLayerPanel from './CloudLayerPanel.svelte';
    import { currentLocale, t } from '../lib/i18n';
    import { formatLat, formatLon } from '../lib/format';
    import type { CrossSection, CrossVariable, LatLon } from '../lib/crossSection';
    import type { AerosolOptions, FireCloudResult, FireRay } from '../lib/fireCloud';
    import type { SunEventChoice } from '../lib/fireGlow';
    import type { CloudTableRow } from '../lib/cloudTable';
    import type { BarbProjection } from '../render/crossSection';

    export let section: CrossSection | null = null;
    export let start: LatLon | null = null;
    export let placeName = '';
    export let model = '';
    export let azimuth = 0;
    export let selectedDistanceKm: number | null = null;
    export let validDateLabel = '';
    export let validTimeLabel = '';
    export let variable: CrossVariable = 'cloud';
    export let showClouds = false;
    export let showBarbs = true;
    export let showFireRays = true;
    export let barbProjection: BarbProjection = 'projected';
    export let fireCloud: FireCloudResult | null = null;
    export let glowSeries: FireRay[] = [];
    export let selectedCloudLayer: number | null = null;
    export let selectedGlowEvent: SunEventChoice | null = null;
    export let selectedGlowIndex: number | null = null;
    export let aerosol: AerosolOptions;
    export let cloudTable: CloudTableRow[] = [];
    export let status: 'idle' | 'loading' | 'ready' | 'error' = 'ready';

    $: location = placeName || (start ? `${formatLat(start.lat)} ${formatLon(start.lon)}` : '');
    $: coords = start ? `${formatLat(start.lat)}  ${formatLon(start.lon)}` : '';
    $: validLabel = `${validDateLabel} ${validTimeLabel}`.trim();
    $: detailLine =
        selectedDistanceKm !== null
            ? `${t('选中距离')} ${selectedDistanceKm.toFixed(0)} km`
            : `${t('方位角')} ${azimuth.toFixed(0)}°`;
</script>

<div class="share-export">
    <header class="export-head">
        <div class="export-title">
            {t('火烧云探针')} · sunsetbot
        </div>
        <div class="export-subtitle">{t('大气截面与光谱')}</div>
    </header>

    <div class="export-meta">
        <div class="meta-location">
            <span class="meta-label">{t('地点')}</span>
            <b>{location}</b>
            <code>{coords}</code>
        </div>
        <div class="meta-time">
            <span class="meta-label">{t('有效时间')}</span>
            <b>{validLabel}</b>
            <span class="meta-detail">{detailLine}</span>
        </div>
    </div>

    <div class="export-parameters">
        {model.toUpperCase()} · {t('方位角')} {azimuth.toFixed(0)}°
    </div>

    <section class="export-section">
        <h2>{t('大气截面')}</h2>
        <CrossSectionCanvas
            {section}
            {variable}
            {showClouds}
            {showBarbs}
            {showFireRays}
            {barbProjection}
            {azimuth}
            {selectedDistanceKm}
            {fireCloud}
            {glowSeries}
            {selectedCloudLayer}
            {status}
        />
    </section>

    <section class="export-section export-clouds">
        <h2>{t('云层列表')} · {t('光路详情')}</h2>
        <CloudLayerPanel
            {cloudTable}
            {fireCloud}
            {glowSeries}
            {selectedCloudLayer}
            {selectedGlowEvent}
            {selectedGlowIndex}
            autoSelectFirst={false}
            {showFireRays}
            hasSection={section !== null}
            loading={false}
            {aerosol}
            on:selectlayer
        />
    </section>

    <footer class="export-foot">
        Data: Windy.com · windy-plugin-fire-cloud-probe ·
        {new Date().toLocaleString(currentLocale())}
    </footer>
</div>

<style lang="less">
    @import '../styles/tokens.less';

    .share-export {
        width: 1200px;
        box-sizing: border-box;
        padding: 46px 48px 34px;
        color: #eef2f7;
        background: linear-gradient(135deg, #121923 0%, #0d131b 100%);
        font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
        font-size: 16px;
        line-height: 1.4;
        container-type: inline-size;
    }

    .export-head {
        border-left: 7px solid @accent;
        padding-left: 22px;
    }

    .export-title {
        color: @accent;
        font-size: 48px;
        font-weight: 600;
        line-height: 1.1;
    }

    .export-subtitle {
        margin-top: 8px;
        color: #9aa6b5;
        font-size: 23px;
    }

    .export-meta {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 0.85fr);
        gap: 40px;
        margin-top: 34px;
        padding-top: 26px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
    }

    .meta-location,
    .meta-time {
        min-width: 0;
    }

    .meta-label {
        display: block;
        color: #6f7b8b;
        font-size: 18px;
        font-weight: 500;
    }

    .meta-location b,
    .meta-time b {
        display: block;
        margin-top: 5px;
        overflow: hidden;
        color: #eef2f7;
        font-size: 30px;
        font-weight: 500;
        line-height: 1.25;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .meta-location code {
        display: block;
        margin-top: 5px;
        color: #9aa6b5;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 19px;
    }

    .meta-detail {
        display: block;
        margin-top: 7px;
        color: #9aa6b5;
        font-size: 19px;
    }

    .export-parameters {
        margin-top: 22px;
        color: #6f7b8b;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 20px;
        font-weight: 500;
    }

    .export-section {
        margin-top: 30px;
        padding-top: 22px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
    }

    .export-section h2 {
        margin: 0 0 12px;
        color: rgba(230, 233, 239, 0.72);
        font-size: 18px;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
    }

    .export-clouds {
        margin-top: 28px;
    }

    .export-foot {
        margin-top: 30px;
        color: #6f7b8b;
        font-size: 14px;
    }
</style>
