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
    export let getCanvas: () => HTMLCanvasElement | undefined | null = () => null;

    type State = 'idle' | 'busy' | 'done' | 'error';

    let state: State = 'idle';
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

    const fitText = (
        ctx: CanvasRenderingContext2D,
        text: string,
        maxWidth: number,
    ): string => {
        if (ctx.measureText(text).width <= maxWidth) return text;
        let value = text;
        while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
            value = value.slice(0, -1);
        }
        return `${value}…`;
    };

    const drawCard = async (): Promise<HTMLCanvasElement | null> => {
        const source = getCanvas();
        if (!section || !start || !source || source.width <= 0 || source.height <= 0) return null;

        if (document.fonts?.ready) await document.fonts.ready;

        const W = 1200;
        const H = 1500;
        const card = document.createElement('canvas');
        card.width = W;
        card.height = H;
        const ctx = card.getContext('2d');
        if (!ctx) return null;

        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#121923');
        bg.addColorStop(1, '#0d131b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        const accent = '#ffcf87';
        const text = '#eef2f7';
        const muted = '#9aa6b5';
        const dim = '#6f7b8b';

        // Header.
        ctx.fillStyle = accent;
        ctx.fillRect(64, 58, 7, 104);
        ctx.fillStyle = accent;
        ctx.font = '600 44px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('火烧云探针'), 94, 104);
        ctx.fillStyle = muted;
        ctx.font = '400 21px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('大气截面与光谱'), 96, 140);

        // Location and valid time.
        const location = placeName || `${formatLat(start.lat)} ${formatLon(start.lon)}`;
        ctx.fillStyle = dim;
        ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('地点'), 64, 220);
        ctx.fillStyle = text;
        ctx.font = '500 27px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(fitText(ctx, location, 660), 64, 254);
        ctx.fillStyle = muted;
        ctx.font = '400 17px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
            `${formatLat(start.lat)}  ${formatLon(start.lon)}`,
            64,
            282,
        );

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

        // Parameters.
        ctx.fillStyle = dim;
        ctx.font = '400 15px ui-monospace, SFMono-Regular, Menlo, monospace';
        const params = `${model.toUpperCase()}  ·  ${t('方位角')} ${azimuth.toFixed(0)}°  ·  1000 km / 21`;
        ctx.fillText(params, 64, 330);

        // Cross-section snapshot.
        const imageX = 64;
        const imageY = 365;
        const imageW = W - 128;
        const imageH = Math.min(760, (source.height / Math.max(1, source.width)) * imageW);
        ctx.save();
        roundRect(ctx, imageX - 1, imageY - 1, imageW + 2, imageH + 2, 14);
        ctx.clip();
        ctx.fillStyle = '#171e27';
        ctx.fillRect(imageX - 1, imageY - 1, imageW + 2, imageH + 2);
        ctx.drawImage(source, 0, 0, source.width, source.height, imageX, imageY, imageW, imageH);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,207,135,0.32)';
        ctx.lineWidth = 1;
        roundRect(ctx, imageX - 0.5, imageY - 0.5, imageW + 1, imageH + 1, 14);
        ctx.stroke();

        // Caption and footer.
        const footerY = Math.max(imageY + imageH + 52, 1280);
        ctx.fillStyle = muted;
        ctx.font = '400 16px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(t('大气截面 · 21 点探空'), 64, footerY);

        ctx.fillStyle = dim;
        ctx.font = '400 14px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(
            `Data: Windy.com  ·  windy-plugin-fire-cloud-probe  ·  ${new Date().toLocaleString(currentLocale())}`,
            64,
            H - 58,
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
                setState('error');
                return;
            }
            const file = new File([blob], filename(), { type: 'image/png' });
            if (navigator.canShare?.({ files: [file] })) {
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
                }
            }
            download(blob);
            setState('done');
        } catch {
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
