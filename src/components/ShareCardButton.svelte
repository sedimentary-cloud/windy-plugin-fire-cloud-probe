<script lang="ts">
    import { onDestroy } from 'svelte';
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

    const loadImage = (url: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('snapshot image failed'));
            image.src = url;
        });

    /**
     * Snapshot one rendered section without an external dependency.
     *
     * The DOM is cloned into an SVG foreignObject with all page styles, and
     * canvases are replaced by data-URL images. No map tiles or remote images
     * are present in these sections, so the resulting canvas stays untainted.
     */
    const captureElementImpl = async (
        element: HTMLElement,
        scale = 2,
    ): Promise<HTMLCanvasElement | null> => {
        const rect = element.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return null;

        const clone = element.cloneNode(true) as HTMLElement;
        clone.removeAttribute('id');
        clone.style.width = `${rect.width}px`;
        clone.style.height = `${rect.height}px`;
        clone.style.margin = '0';
        clone.style.transform = 'none';

        const sourceCanvases = Array.from(element.querySelectorAll('canvas'));
        const cloneCanvases = Array.from(clone.querySelectorAll('canvas'));
        let canvasFailed = false;
        cloneCanvases.forEach((target, index) => {
            const source = sourceCanvases[index] as HTMLCanvasElement | undefined;
            if (!source) return;
            try {
                const image = document.createElement('img');
                image.src = source.toDataURL('image/png');
                const sourceRect = source.getBoundingClientRect();
                image.style.width = `${sourceRect.width}px`;
                image.style.height = `${sourceRect.height}px`;
                image.setAttribute('width', String(Math.round(sourceRect.width)));
                image.setAttribute('height', String(Math.round(sourceRect.height)));
                target.replaceWith(image);
            } catch (error) {
                canvasFailed = true;
                console.warn('[share-card] canvas snapshot failed', error);
                target.remove();
            }
        });
        if (canvasFailed) return null;

        const computed = getComputedStyle(element);
        const root = document.createElement('div');
        root.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
        root.style.cssText = [
            `width:${rect.width}px`,
            `height:${rect.height}px`,
            'overflow:hidden',
            'container-type:inline-size',
            'background:#121923',
            `color:${computed.color || '#e6e9ef'}`,
            `font-family:${computed.fontFamily || 'system-ui, sans-serif'}`,
            `font-size:${computed.fontSize || '14px'}`,
            `line-height:${computed.lineHeight || 'normal'}`,
        ].join(';');

        const style = document.createElement('style');
        style.textContent = Array.from(document.querySelectorAll('style'))
            .map(node => node.textContent ?? '')
            .join('\n');
        root.append(style, clone);

        const serialized = new XMLSerializer().serializeToString(root);
        const svg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="${rect.width}" height="${rect.height}" ` +
            `viewBox="0 0 ${rect.width} ${rect.height}">` +
            `<foreignObject x="0" y="0" width="100%" height="100%">${serialized}</foreignObject>` +
            '</svg>';

        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        try {
            const image = await loadImage(url);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(rect.width * scale));
            canvas.height = Math.max(1, Math.round(rect.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            ctx.fillStyle = '#121923';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
            return canvas;
        } catch (error) {
            console.warn('[share-card] foreignObject snapshot failed', error);
            return null;
        } finally {
            URL.revokeObjectURL(url);
        }
    };

    const captureElement = async (
        element: HTMLElement,
        scale = 2,
    ): Promise<HTMLCanvasElement | null> => {
        try {
            return await captureElementImpl(element, scale);
        } catch (error) {
            console.warn('[share-card] section snapshot exception', error);
            return null;
        }
    };

    const drawCard = async (): Promise<HTMLCanvasElement | null> => {
        if (!section || !start) return null;
        if (document.fonts?.ready) await document.fonts.ready;

        const crossEl = document.getElementById('share-cross-section');
        const rayEl = document.getElementById('share-ray-details');
        const cross = crossEl ? await captureElement(crossEl) : null;
        const ray = rayEl ? await captureElement(rayEl) : null;
        if (!cross && !ray) return null;

        const k = window.innerWidth >= 720 ? 1 : 0.66;
        const imageW = 1072;
        const images: Array<{ canvas: HTMLCanvasElement; height: number }> = [];
        for (const canvas of [cross, ray]) {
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

        const imageY = 365;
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

        // Header.
        ctx.fillStyle = accent;
        ctx.fillRect(64, 58, 7, 104);
        ctx.font = '600 44px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('火烧云探针'), 94, 104);
        ctx.fillStyle = muted;
        ctx.font = '400 21px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('大气截面与光谱'), 96, 140);

        // Location and time.
        const location = placeName || `${formatLat(start.lat)} ${formatLon(start.lon)}`;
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
        ctx.font = '400 15px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
            `${model.toUpperCase()}  ·  ${t('方位角')} ${azimuth.toFixed(0)}°  ·  1000 km / 21`,
            64,
            330,
        );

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
            ctx.strokeStyle = 'rgba(255,207,135,0.32)';
            ctx.lineWidth = 1;
            roundRect(ctx, 63.5, y - 0.5, imageW + 1, item.height + 1, 14);
            ctx.stroke();
            y += item.height + gap;
        }

        ctx.fillStyle = muted;
        ctx.font = '400 16px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('大气截面 · 21 点探空'), 64, footerY);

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
