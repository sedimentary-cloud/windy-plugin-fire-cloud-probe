<script lang="ts">
    import { onDestroy } from 'svelte';
    import html2canvas from 'html2canvas';
    import { currentLocale, t } from '../lib/i18n';
    import { formatLat, formatLon } from '../lib/format';
    import type { CrossSection, LatLon } from '../lib/crossSection';

    export let section: CrossSection | null = null;
    export let start: LatLon | null = null;
    export let placeName = '';
    export let model = '';
    export let azimuth = 0;
    export let selectedDistanceKm: number | null = null;
    export let validDateLabel = '';
    export let validTimeLabel = '';
    export let ready = false;

    type State = 'idle' | 'busy' | 'done' | 'error';

    let state: State = 'idle';
    let resetTimer: ReturnType<typeof setTimeout> | null = null;

    const BASE_W = 1200;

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

    const roundRect = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
    ) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    };

    const fitText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string => {
        if (ctx.measureText(text).width <= maxWidth) return text;
        let value = text;
        while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
            value = value.slice(0, -1);
        }
        return `${value}…`;
    };

    /**
     * Rasterize one rendered section. html2canvas draws the DOM directly
     * instead of loading an SVG foreignObject, so the resulting canvas stays
     * origin-clean and can be passed to toBlob/Web Share.
     */
    const captureElement = async (
        element: HTMLElement,
        scale = 2,
    ): Promise<HTMLCanvasElement | null> => {
        const rect = element.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return null;
        try {
            return await html2canvas(element, {
                backgroundColor: '#121923',
                scale,
                logging: false,
                useCORS: true,
                allowTaint: false,
                width: Math.ceil(rect.width),
                height: Math.ceil(rect.height),
                windowWidth: document.documentElement.clientWidth,
                windowHeight: document.documentElement.clientHeight,
                scrollX: 0,
                scrollY: 0,
            });
        } catch (error) {
            console.warn('[share-card] html2canvas snapshot failed', error);
            return null;
        }
    };

    const drawCard = async (): Promise<HTMLCanvasElement | null> => {
        if (!section || !start) return null;
        if (document.fonts?.ready) await document.fonts.ready;

        const wide = window.innerWidth >= 720;
        const k = wide ? 1 : 0.72;
        const crossEl = document.getElementById('share-cross-section');
        const cloudEl = document.getElementById('share-cloud-list');
        const rayEl = document.getElementById('share-ray-details');
        const cross = crossEl ? await captureElement(crossEl) : null;
        const cloud = cloudEl ? await captureElement(cloudEl) : null;
        const ray = rayEl ? await captureElement(rayEl) : null;
        if (!cross && !cloud && !ray) return null;

        const imageW = 1072;
        const images: Array<{ canvas: HTMLCanvasElement; height: number }> = [];
        for (const canvas of [cross, cloud, ray]) {
            if (!canvas) continue;
            images.push({ canvas, height: (canvas.height / canvas.width) * imageW });
        }
        if (images.length === 0) {
            // Safari/WebView foreignObject fallback: still export the live
            // cross-section canvas rather than failing the whole action.
            const fallback = document.querySelector<HTMLCanvasElement>(
                '#share-cross-section canvas',
            );
            if (fallback && fallback.width > 0 && fallback.height > 0) {
                console.warn('[share-card] using canvas-only fallback');
                images.push({
                    canvas: fallback,
                    height: (fallback.height / fallback.width) * imageW,
                });
            }
        }
        if (images.length === 0) return null;

        const imageY = wide ? 365 : 540;
        const gap = 28;
        const imagesHeight =
            images.reduce((sum, item) => sum + item.height, 0) +
            Math.max(0, images.length - 1) * gap;
        const footerY = Math.max(imageY + imagesHeight + 52, 1280);
        const Hbase = Math.max(1500, footerY + 70);
        let W = Math.round(BASE_W * k);
        let H = Math.round(Hbase * k);
        // Keep the bitmap within common browser canvas limits.
        const down = Math.min(1, 8192 / W, 8192 / H);
        W = Math.max(1, Math.round(W * down));
        H = Math.max(1, Math.round(H * down));
        if (down < 1) console.warn('[share-card] shrinking oversized card', { W, H });

        const card = document.createElement('canvas');
        card.width = W;
        card.height = H;
        const ctx = card.getContext('2d');
        if (!ctx) return null;
        ctx.scale(k * down, k * down);

        const bg = ctx.createLinearGradient(0, 0, BASE_W, Hbase);
        bg.addColorStop(0, '#121923');
        bg.addColorStop(1, '#0d131b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, BASE_W, Hbase);

        const accent = '#ffcf87';
        const text = '#eef2f7';
        const muted = '#9aa6b5';
        const dim = '#6f7b8b';

        // Header. Mobile gets a 30% type increase for the title block.
        const titleSize = wide ? 44 : 57;
        const subtitleSize = wide ? 21 : 27;
        ctx.fillStyle = accent;
        ctx.fillRect(64, 58, 7, wide ? 104 : 126);
        ctx.font = `600 ${titleSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillText(`${t('火烧云探针')} · sunsetbot`, 94, wide ? 104 : 112);
        ctx.fillStyle = muted;
        ctx.font = `400 ${subtitleSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillText(t('大气截面与光谱'), 96, wide ? 140 : 160);

        // Location and time.
        const location = placeName || `${formatLat(start.lat)} ${formatLon(start.lon)}`;
        if (wide) {
            ctx.fillStyle = dim;
            ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(t('地点'), 64, 220);
            ctx.fillStyle = text;
            ctx.font = '500 27px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(fitText(ctx, location, 660), 64, 254);
            ctx.fillStyle = muted;
            ctx.font = '400 17px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillText(`${formatLat(start.lat)}  ${formatLon(start.lon)}`, 64, 282);

            ctx.fillStyle = dim;
            ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(t('有效时间'), 780, 220);
            ctx.fillStyle = text;
            ctx.font = '500 25px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(`${validDateLabel} ${validTimeLabel}`.trim(), 780, 254);
            ctx.fillStyle = muted;
            ctx.font = '400 17px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(
                selectedDistanceKm !== null
                    ? `${t('选中距离')} ${selectedDistanceKm.toFixed(0)} km`
                    : `${t('方位角')} ${azimuth.toFixed(0)}°`,
                780,
                282,
            );

            ctx.fillStyle = dim;
            ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillText(
                `${model.toUpperCase()}  ·  ${t('方位角')} ${azimuth.toFixed(0)}°`,
                64,
                316,
            );
        } else {
            // Phones get a single-column metadata block: the two-column
            // version makes location/time too small to read.
            ctx.fillStyle = dim;
            ctx.font = '500 29px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(t('地点'), 64, 226);
            ctx.fillStyle = text;
            ctx.font = '600 47px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(fitText(ctx, location, 1072), 64, 274);
            ctx.fillStyle = muted;
            ctx.font = '400 26px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillText(`${formatLat(start.lat)}  ${formatLon(start.lon)}`, 64, 308);

            ctx.strokeStyle = 'rgba(255,255,255,0.12)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(64, 338);
            ctx.lineTo(1136, 338);
            ctx.stroke();

            ctx.fillStyle = dim;
            ctx.font = '500 29px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(t('有效时间'), 64, 378);
            ctx.fillStyle = text;
            ctx.font = '500 42px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(
                fitText(ctx, `${validDateLabel} ${validTimeLabel}`.trim(), 1072),
                64,
                426,
            );
            ctx.fillStyle = muted;
            ctx.font = '400 26px system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText(
                selectedDistanceKm !== null
                    ? `${t('选中距离')} ${selectedDistanceKm.toFixed(0)} km`
                    : `${t('方位角')} ${azimuth.toFixed(0)}°`,
                64,
                460,
            );

            ctx.fillStyle = dim;
            ctx.font = '500 22px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillText(
                `${model.toUpperCase()}  ·  ${t('方位角')} ${azimuth.toFixed(0)}°`,
                64,
                500,
            );
        }

        // Captured sections.
        let y = imageY;
        for (const item of images) {
            ctx.save();
            roundRect(ctx, 63, y - 1, imageW + 2, item.height + 2, 14);
            ctx.clip();
            ctx.fillStyle = '#171e27';
            ctx.fillRect(63, y - 1, imageW + 2, item.height + 2);
            ctx.drawImage(item.canvas, 64, y, imageW, item.height);
            ctx.restore();
            y += item.height + gap;
        }

        ctx.fillStyle = dim;
        ctx.font = '400 14px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(
            `Data: Windy.com  ·  windy-plugin-fire-cloud-probe  ·  ${new Date().toLocaleString(currentLocale())}`,
            64,
            Hbase - 58,
        );

        return card;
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
            const card = await drawCard();
            const blob = card ? await canvasToBlob(card) : null;
            if (!blob) {
                console.error('[share-card] drawCard/toBlob failed', {
                    hasCard: Boolean(card),
                    size: card ? `${card.width}x${card.height}` : null,
                });
                setState('error');
                return;
            }
            let canShareFile = false;
            let file: File | null = null;
            try {
                file = new File([blob], filename(), { type: 'image/png' });
                canShareFile = Boolean(navigator.canShare?.({ files: [file] }));
            } catch (error) {
                console.warn('[share-card] file/share support check failed', error);
            }

            if (file && canShareFile) {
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
</style>
