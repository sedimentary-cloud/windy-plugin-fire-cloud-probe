<script lang="ts">
    import { createEventDispatcher, onDestroy, onMount, tick } from 'svelte';
    import {
        elevationAtDistance,
        positionAtDistance,
        type CrossSection,
        type CrossVariable,
    } from '../lib/crossSection';
    import type { FireCloudResult, FireRay } from '../lib/fireCloud';
    import { formatLat, formatLon, formatValue, formatWind } from '../lib/format';
    import { EMPTY_HOVER_VALUES, sampleHover, type HoverValues } from '../lib/hover';
    import { t } from '../lib/i18n';
    import {
        plotMarginForWidth,
        renderCrossSection,
        type BarbProjection,
    } from '../render/crossSection';

    export let section: CrossSection | null = null;
    export let variable: CrossVariable = 'cloud';
    export let showClouds = false;
    export let showBarbs = true;
    export let showFireRays = true;
    export let barbProjection: BarbProjection = 'projected';
    export let azimuth = 90;
    export let selectedDistanceKm: number | null = null;
    export let fireCloud: FireCloudResult | null = null;
    export let glowSeries: FireRay[] = [];
    export let selectedCloudLayer: number | null = null;
    export let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';

    const dispatch = createEventDispatcher<{
        selectdistance: number;
        setfirebase: number;
        hoverposition: { lat: number; lon: number } | null;
    }>();

    interface HoverInfo {
        x: number;
        y: number;
        lat: number;
        lon: number;
        distanceKm: number;
        z: number;
        ground: number;
    }

    let canvas: HTMLCanvasElement | undefined;
    let hover: HoverInfo | null = null;
    let hoverValues: HoverValues = EMPTY_HOVER_VALUES;
    let hoverLeft = 4;
    let hoverTop = 4;
    let plotLeft = 52;
    let plotRight = 64;
    let plotTop = 24;
    let plotBottom = 34;
    let hoverInfoEl: HTMLDivElement | undefined;
    let resizeObserver: ResizeObserver | null = null;

    const positionHover = () => {
        if (!canvas || !hover || !hoverInfoEl) return;
        const wrap = canvas.parentElement;
        if (!wrap) return;
        const rect = wrap.getBoundingClientRect();
        const w = hoverInfoEl.offsetWidth;
        const h = hoverInfoEl.offsetHeight;
        let left = hover.x + 12;
        if (left + w > rect.width - 4) left = hover.x - w - 12;
        let top = hover.y - 8;
        if (top + h > rect.height - 4) top = hover.y - h - 8;
        hoverLeft = Math.max(4, Math.min(left, rect.width - w - 4));
        hoverTop = Math.max(4, Math.min(top, rect.height - h - 4));
    };

    const hideHover = () => {
        hover = null;
        dispatch('hoverposition', null);
    };

    /** Show the pinned readout at a plot coordinate. Used by hover and tap. */
    const updateHoverAt = (x: number, y: number, rect: DOMRect) => {
        if (!section) return;
        const margin = plotMarginForWidth(rect.width);
        plotLeft = margin.left;
        plotRight = margin.right;
        plotTop = margin.top;
        plotBottom = margin.bottom;
        const plotW = rect.width - margin.left - margin.right;
        const plotH = rect.height - margin.top - margin.bottom;
        if (
            x < margin.left ||
            x > margin.left + plotW ||
            y < margin.top ||
            y > margin.top + plotH
        ) {
            hideHover();
            return;
        }

        const f = (x - margin.left) / plotW;
        const distanceKm = f * section.totalKm;
        const z = (1 - (y - margin.top) / plotH) * section.maxHeightM;
        const position = positionAtDistance(section.points, distanceKm);
        if (!position) return;
        const ground = elevationAtDistance(section.points, distanceKm) ?? 0;
        hover = {
            x,
            y,
            lat: position.lat,
            lon: position.lon,
            distanceKm,
            z: Math.max(0, Math.min(section.maxHeightM, z)),
            ground,
        };

        dispatch('hoverposition', { lat: position.lat, lon: position.lon });
        void tick().then(positionHover);
    };

    const onCanvasMove = (event: MouseEvent) => {
        if (!canvas || !section || status !== 'ready') return;
        const rect = canvas.getBoundingClientRect();
        updateHoverAt(event.clientX - rect.left, event.clientY - rect.top, rect);
    };

    const onCanvasClick = (event: MouseEvent) => {
        if (!canvas || !section || status !== 'ready') return;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const margin = plotMarginForWidth(rect.width);
        const plotW = rect.width - margin.left - margin.right;
        const plotH = rect.height - margin.top - margin.bottom;
        if (
            x < margin.left ||
            x > margin.left + plotW ||
            y < margin.top ||
            y > margin.top + plotH
        ) {
            return;
        }
        const z = Math.max(
            0,
            Math.min(
                section.maxHeightM,
                (1 - (y - margin.top) / plotH) * section.maxHeightM,
            ),
        );
        const f = (x - margin.left) / plotW;
        const distanceKm = Math.max(0, Math.min(section.totalKm, f * section.totalKm));

        if (showFireRays) {
            // Fire-ray picking uses the clicked height as the ray origin (x=0),
            // while the same click selects the sounding at the clicked distance.
            // The two must update together; do not return before selectdistance.
            const ground = section.points[0]?.elevation ?? 0;
            dispatch('setfirebase', Math.max(ground, z));
        }
        dispatch('selectdistance', distanceKm);
        // Touch has no hover: pin the readout at the tapped location.
        updateHoverAt(x, y, rect);
    };

    const drawCanvas = () => {
        if (!canvas || !section) return;
        renderCrossSection(canvas, {
            section,
            variable,
            showClouds,
            showBarbs,
            showFireRays,
            barbProjection,
            azimuth,
            selectedDistanceKm,
            fireCloud,
            glowSeries,
            selectedCloudLayer,
        });
    };

    $: hoverValues =
        hover && section ? sampleHover(section, hover.distanceKm, hover.z) : EMPTY_HOVER_VALUES;

    let lastSection: CrossSection | null = null;
    $: if (section !== lastSection) {
        lastSection = section;
        hideHover();
    }
    $: if (status !== 'ready' && hover) hideHover();

    $: if (canvas && section) {
        void variable;
        void showClouds;
        void showBarbs;
        void showFireRays;
        void barbProjection;
        void azimuth;
        void selectedDistanceKm;
        void fireCloud;
        void glowSeries;
        void selectedCloudLayer;
        drawCanvas();
    }

    onMount(() => {
        if (!canvas) return;
        resizeObserver = new ResizeObserver(() => drawCanvas());
        resizeObserver.observe(canvas);
        drawCanvas();
    });

    onDestroy(() => {
        resizeObserver?.disconnect();
        hideHover();
    });
</script>

    <div class="canvas-wrap">
        <canvas
            bind:this={canvas}
            on:mousemove={onCanvasMove}
            on:mouseleave={hideHover}
            on:click={onCanvasClick}
        ></canvas>
        {#if hover}
            <div
                class="hover-line"
                style="left:{hover.x}px; top:{plotTop}px; bottom:{plotBottom}px"
            ></div>
            <div
                class="hover-line-horizontal"
                style="top:{hover.y}px; left:{plotLeft}px; right:{plotRight}px"
            ></div>
            <div
                class="hover-info"
                bind:this={hoverInfoEl}
                style="left:{hoverLeft}px; top:{hoverTop}px"
            >
                <div><span>{t('纬度')}</span><b>{formatLat(hover.lat)}</b></div>
                <div><span>{t('经度')}</span><b>{formatLon(hover.lon)}</b></div>
                <div><span>{t('距离')}</span><b>{hover.distanceKm.toFixed(0)} km</b></div>
                <div><span>{t('高度')}</span><b>{hover.z.toFixed(0)} m MSL</b></div>
                <div><span>{t('地面')}</span><b>{hover.ground.toFixed(0)} m</b></div>
                <div class="hover-values">
                    <div><span>T</span><b>{formatValue(hoverValues.t, 1, '°C')}</b></div>
                    <div><span>RH</span><b>{formatValue(hoverValues.rh, 0, '%')}</b></div>
                    <div><span>{t('云量')}</span><b>{formatValue(hoverValues.cloud, 0, '%')}</b></div>
                    <div>
                        <span>{t('风（原始）')}</span>
                        <b>{formatWind(hoverValues.wind, hoverValues.windDir)}</b>
                    </div>
                </div>
                {#if hover.z < hover.ground}
                    <div class="below">{t('地下')}</div>
                {/if}
            </div>
        {/if}
        {#if status === 'loading'}
            <div class="overlay">{t('加载中…')}</div>
        {/if}
    </div>


<style lang="less">
    .hover-line,
    .hover-line-horizontal {
        position: absolute;
        background: rgba(255, 207, 135, 0.55);
        pointer-events: none;
    }

    .hover-line {
        width: 1px;
    }

    .hover-line-horizontal {
        height: 1px;
    }

    .hover-info {
        position: absolute;
        z-index: 2;
        width: 216px;
        padding: 6px 8px;
        border: 1px solid var(--tooltip-border, rgba(255, 255, 255, 0.18));
        border-radius: var(--tooltip-radius, 4px);
        background: var(--tooltip-bg, rgba(16, 18, 22, 0.94));
        pointer-events: none;
        font-family: var(--tooltip-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: var(--tooltip-font-size, 12.5px);
        line-height: 1.45;

        div {
            display: flex;
            justify-content: space-between;
            gap: 8px;
        }

        span {
            color: var(--tooltip-muted, #b8c2d0);
        }

        b {
            color: var(--tooltip-text, #e6e9ef);
            font-weight: 500;
            white-space: nowrap;
        }

        .hover-values {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4px 8px;
            margin-top: 4px;
            padding-top: 4px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);

            > div {
                display: flex;
                flex-direction: column;
                gap: 1px;
                min-width: 0;
            }

            span {
                font-size: 9px;
                opacity: 0.45;
            }

            b {
                font-size: 10.5px;
                color: #ffcf87;
                white-space: nowrap;
            }
        }

        .below {
            margin-top: 3px;
            padding-top: 3px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            color: #ffcf87;
            opacity: 0.9;
        }
    }

    .canvas-wrap {
        position: relative;
        width: 100%;
        height: 430px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        overflow: hidden;
        background: #1c2027;

        canvas {
            display: block;
            width: 100%;
            height: 100%;
            touch-action: manipulation;
        }

        @container (max-width: 560px) {
        .canvas-wrap {
            height: 300px;
        }
    }

    .overlay {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(20, 24, 30, 0.55);
            backdrop-filter: blur(1px);
            -webkit-backdrop-filter: blur(1px);
            font-size: 15px;
            color: #ffcf87;
        }
    }

</style>
