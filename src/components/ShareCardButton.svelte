<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import html2canvas from 'html2canvas';
    import ShareCardExport from './ShareCardExport.svelte';
    import { t } from '../lib/i18n';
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
    export let ready = false;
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
    export let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';

    type State = 'idle' | 'busy' | 'done' | 'error';

    let state: State = 'idle';
    let showExport = false;
    let exportHost: HTMLDivElement | undefined;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;

    const resetState = () => {
        if (resetTimer !== null) clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
            state = 'idle';
            resetTimer = null;
        }, 2400);
    };

    const setState = (next: State) => {
        state = next;
        if (next === 'done' || next === 'error') resetState();
    };

    const nextFrame = () =>
        new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    const captureExport = async (): Promise<HTMLCanvasElement | null> => {
        showExport = true;
        await tick();
        if (!exportHost) {
            showExport = false;
            return null;
        }

        try {
            if (document.fonts?.ready) await document.fonts.ready;
            // Two frames let CrossSectionCanvas and the CloudLayerPanel
            // ResizeObservers finish their first draw at the fixed width.
            await nextFrame();
            await nextFrame();
            await new Promise<void>(resolve => setTimeout(resolve, 80));

            const root = exportHost.querySelector<HTMLElement>('.share-export');
            if (!root) return null;
            const width = root.scrollWidth;
            const height = root.scrollHeight;
            if (width < 100 || height < 100) return null;

            const scale = Math.min(2, 8192 / width, 8192 / height);
            return await html2canvas(root, {
                backgroundColor: '#121923',
                scale,
                logging: false,
                useCORS: true,
                allowTaint: false,
                width,
                height,
                windowWidth: 1024,
                windowHeight: Math.max(800, height + 100),
                scrollX: 0,
                scrollY: 0,
            });
        } catch (error) {
            console.error('[share-card] fixed export capture failed', error);
            return null;
        } finally {
            showExport = false;
            await tick();
        }
    };

    const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
        new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

    const filename = (): string => {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
        return `fire-cloud-probe-${stamp}.png`;
    };

    const download = (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename();
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    };

    const exportCard = async () => {
        if (state === 'busy' || !section || !start || !ready) return;
        setState('busy');
        try {
            const card = await captureExport();
            const blob = card ? await canvasToBlob(card) : null;
            if (!blob) {
                console.error('[share-card] fixed export produced no image', {
                    hasCard: Boolean(card),
                    size: card ? `${card.width}x${card.height}` : null,
                });
                setState('error');
                return;
            }

            let shareSupported = false;
            let file: File | null = null;
            try {
                file = new File([blob], filename(), { type: 'image/png' });
                shareSupported = Boolean(navigator.canShare?.({ files: [file] }));
            } catch (error) {
                console.warn('[share-card] file/share support check failed', error);
            }

            if (file && shareSupported) {
                try {
                    await navigator.share({
                        files: [file],
                        title: t('火烧云探针'),
                        text: `${placeName || t('大气截面与光谱')} · Windy.com`,
                    });
                    setState('done');
                    return;
                } catch (error) {
                    if (error instanceof DOMException && error.name === 'AbortError') {
                        setState('idle');
                        return;
                    }
                    console.warn('[share-card] navigator.share failed, downloading', error);
                }
            }
            download(blob);
            setState('done');
        } catch (error) {
            console.error('[share-card] export failed', error);
            setState('error');
        }
    };

    onDestroy(() => {
        if (resetTimer !== null) clearTimeout(resetTimer);
    });
</script>

<button
    type="button"
    class="share-card-button"
    disabled={state === 'busy' || !ready || !section || !start}
    aria-label={t('分享卡片')}
    title={t('分享卡片')}
    on:click={exportCard}
>
    {#if state === 'busy'}
        {t('生成中…')}
    {:else if state === 'done'}
        {t('已生成')}
    {:else if state === 'error'}
        {t('失败')}
    {:else}
        {t('分享卡片')}
    {/if}
</button>

{#if showExport}
    <div class="share-export-host" bind:this={exportHost} aria-hidden="true">
        <ShareCardExport
            {section}
            {start}
            {placeName}
            {model}
            {azimuth}
            {selectedDistanceKm}
            {validDateLabel}
            {validTimeLabel}
            {variable}
            {showClouds}
            {showBarbs}
            {showFireRays}
            {barbProjection}
            {fireCloud}
            {glowSeries}
            {selectedCloudLayer}
            {selectedGlowEvent}
            {selectedGlowIndex}
            {aerosol}
            {cloudTable}
            {status}
        />
    </div>
{/if}

<style lang="less">
    @import '../styles/mixins.less';

    .share-card-button {
        height: 29px;
        padding: 0 9px;
        border: 1px solid @line-control;
        border-radius: @r-sm;
        background: transparent;
        color: rgba(230, 233, 239, 0.62);
        font: inherit;
        font-size: @fs-xl;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;

        &:hover:not(:disabled) {
            color: @text;
            border-color: @line-control-hover;
        }

        &:disabled {
            cursor: default;
            opacity: 0.42;
        }

        .ui-focus-ring(1px);
    }

    .share-export-host {
        position: fixed;
        left: -100000px;
        top: 0;
        width: 1024px;
        pointer-events: none;
        z-index: -1;
    }
</style>
