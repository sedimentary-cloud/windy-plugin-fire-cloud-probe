/**
 * Canvas renderer for the cross-section scene.
 *
 * This module is deliberately DOM-light: `drawCrossSection` receives an
 * already-created 2D context plus CSS-pixel dimensions, so it can be exercised
 * in Node with a recording context. `renderCrossSection` is the thin browser
 * wrapper that owns canvas sizing and device-pixel-ratio.
 */

import { buildBarb } from '../lib/barbs';
import type { CrossSection, CrossVariable } from '../lib/crossSection';
import type { FireCloudResult, FireRay, RGB } from '../lib/fireCloud';
import { stabilityOverlayColor } from '../lib/stability';
import { cloudColor, humidityColor, temperatureColor } from './colors';
import { VIEW_ANGLES_DEG, viewHeightM } from '../lib/viewGeometry';
import { NARROW_PX } from '../lib/breakpoints';

export interface PlotMargin {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export const PLOT_MARGIN: PlotMargin = { left: 52, right: 64, top: 24, bottom: 34 };

/** Keep more of a narrow chart for the actual plot instead of fixed gutters. */
export const plotMarginForWidth = (width: number): PlotMargin =>
    width < NARROW_PX
        ? { left: 38, right: 44, top: 22, bottom: 30 }
        : PLOT_MARGIN;

export type BarbProjection = 'projected' | 'direction';

/**
 * Fire-ray opacity from displayed sRGB brightness. Black is fully transparent;
 * orange/red rays keep a visible stroke. The last (selected) ray is emphasised.
 */
export const rayDisplayAlpha = (rgb: RGB, latest = false): number => {
    const luminance = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
    const clamped = Math.max(0, Math.min(1, luminance));
    return clamped * (latest ? 1 : 0.8);
};

export interface CrossSectionRenderState {
    section: CrossSection;
    variable: CrossVariable;
    showClouds: boolean;
    showBarbs: boolean;
    showFireRays: boolean;
    barbProjection: BarbProjection;
    azimuth: number;
    selectedDistanceKm: number | null;
    fireCloud: FireCloudResult | null;
    glowSeries: FireRay[];
    selectedCloudLayer: number | null;
}

export interface CrossSectionRenderOptions extends CrossSectionRenderState {
    margin?: PlotMargin;
}

export const drawCrossSection = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options: CrossSectionRenderOptions,
): void => {
    ctx.clearRect(0, 0, width, height);

    const {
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
    } = options;
    const margin = options.margin ?? plotMarginForWidth(width);
    const compact = width < NARROW_PX;
    const plotW = Math.max(1, width - margin.left - margin.right);
    const plotH = Math.max(1, height - margin.top - margin.bottom);
    const maxHeight = section.maxHeightM;
    const totalKm = section.totalKm;
    const yOf = (heightM: number) =>
        margin.top + plotH - (Math.max(0, Math.min(maxHeight, heightM)) / maxHeight) * plotH;
    const xOf = (km: number) =>
        margin.left + (totalKm > 0 ? km / totalKm : 0) * plotW;

    ctx.fillStyle = '#1c2027';
    ctx.fillRect(0, 0, width, height);

    const field = variable === 't' ? section.t : variable === 'rh' ? section.rh : section.cloud;
    const color =
        variable === 't'
            ? temperatureColor
            : variable === 'rh'
              ? humidityColor
              : cloudColor;

    // Draw the raster with shared, rounded pixel boundaries and clipping.
    // Without this, fractional cell edges are antialiased and look like
    // thin boundary lines between adjacent rectangles.
    ctx.save();
    ctx.beginPath();
    ctx.rect(margin.left, margin.top, plotW, plotH);
    ctx.clip();
    for (let j = 0; j < section.heights.length - 1; j++) {
        const y0 = yOf(section.heights[j]);
        const y1 = yOf(section.heights[j + 1]);
        const ya = Math.round(Math.min(y0, y1));
        const yb = Math.round(Math.max(y0, y1));
        for (let i = 0; i < section.points.length - 1; i++) {
            const vals = [
                field[j]?.[i],
                field[j]?.[i + 1],
                field[j + 1]?.[i],
                field[j + 1]?.[i + 1],
            ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
            if (vals.length < 2) continue;
            const avg = vals.reduce((sum, v) => sum + v, 0) / vals.length;
            const xa = Math.round(xOf(section.points[i].distanceKm));
            const xb = Math.round(xOf(section.points[i + 1].distanceKm));
            ctx.fillStyle = color(avg);
            ctx.fillRect(xa, ya, Math.max(1, xb - xa), Math.max(1, yb - ya));

            // For cloud cover, overlay the per-cell stability margin.
            // Stable cells are transparent; neutral/unstable cells turn orange.
            if (variable === 'cloud') {
                const stab = [
                    section.stability[j]?.[i],
                    section.stability[j]?.[i + 1],
                    section.stability[j + 1]?.[i],
                    section.stability[j + 1]?.[i + 1],
                ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
                if (stab.length > 0) {
                    const stabAvg = stab.reduce((sum, v) => sum + v, 0) / stab.length;
                    ctx.fillStyle = stabilityOverlayColor(stabAvg, avg);
                    ctx.fillRect(xa, ya, Math.max(1, xb - xa), Math.max(1, yb - ya));
                }
            }
        }
    }
    ctx.restore();

    // z-order: field -> cloud polygons -> terrain mask -> axes.
    // Cloud polygons are below terrain, so the gray terrain layer hides
    // any part of a band that falls below ground. They are off by default.
    if (showClouds) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(margin.left, margin.top, plotW, plotH);
        ctx.clip();
        ctx.strokeStyle = 'rgba(235,245,255,0.45)';
        ctx.lineWidth = 0.8;
        for (let i = 0; i < section.points.length; i++) {
            const point = section.points[i];
            const bands = point.cloudBands ?? [];
            if (bands.length === 0) continue;
            const prev = section.points[i - 1];
            const next = section.points[i + 1];
            const x0 =
                i === 0
                    ? 0
                    : (prev.distanceKm + point.distanceKm) / 2;
            const x1 =
                i === section.points.length - 1
                    ? totalKm
                    : (point.distanceKm + next.distanceKm) / 2;
            const xa = xOf(x0);
            const xb = xOf(x1);
            for (const band of bands) {
                const yLow = yOf(band.lowZ);
                const yHigh = yOf(band.highZ);
                ctx.beginPath();
                ctx.moveTo(xa, yLow);
                ctx.lineTo(xb, yLow);
                ctx.lineTo(xb, yHigh);
                ctx.lineTo(xa, yHigh);
                ctx.closePath();
                ctx.fillStyle = 'rgba(225,240,255,0.22)';
                ctx.fill();
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // Wind barbs: sparse every 2 km vertically and every 2nd point horizontally.
    // They are below terrain so a barb that falls underground is hidden.
    if (showBarbs) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(margin.left, margin.top, plotW, plotH);
        ctx.clip();
        const barbHeightStep = compact ? 4000 : 2000;
        const barbPointStep = compact ? 4 : 2;
        for (let h = 2000; h <= maxHeight; h += barbHeightStep) {
            const j = section.heights.indexOf(h);
            if (j < 0) continue;
            for (let i = 0; i < section.points.length; i += barbPointStep) {
                const speed = section.wind[j]?.[i];
                const dir = section.windDir[j]?.[i];
                if (speed === null || speed === undefined || !Number.isFinite(speed)) continue;
                if (dir === null || dir === undefined || !Number.isFinite(dir)) continue;
                let barbSpeed = speed;
                let barbDir = dir;
                if (barbProjection === 'projected') {
                    const angle = ((dir - azimuth) * Math.PI) / 180;
                    const along = -speed * Math.cos(angle);
                    barbSpeed = Math.abs(along);
                    barbDir = along >= 0 ? 270 : 90;
                }
                const x = xOf(section.points[i].distanceKm);
                const y = yOf(h);
                const geom = buildBarb(x, y, barbDir, barbSpeed);
                if (geom.calm) {
                    ctx.beginPath();
                    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(255,255,255,0.8)';
                    ctx.fill();
                } else {
                    const path = new Path2D(geom.d);
                    ctx.strokeStyle = 'rgba(15,20,28,0.85)';
                    ctx.lineWidth = 2.4;
                    ctx.stroke(path);
                    ctx.fillStyle = 'rgba(255,255,255,0.92)';
                    ctx.fill(path);
                    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
                    ctx.lineWidth = 0.9;
                    ctx.stroke(path);
                }
            }
        }
        ctx.restore();
    }

    // Terrain mask, drawn on top of the field and cloud polygons.
    const drawTerrainMask = () => {
        const current = section;
        if (!current || current.points.length <= 1) return;
        ctx.beginPath();
        current.points.forEach((point, i) => {
            const x = xOf(point.distanceKm);
            const y = yOf(point.elevation);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        const lastX = xOf(current.points[current.points.length - 1].distanceKm);
        const firstX = xOf(current.points[0].distanceKm);
        const bottom = yOf(0);
        ctx.lineTo(lastX, bottom);
        ctx.lineTo(firstX, bottom);
        ctx.closePath();
        ctx.fillStyle = 'rgba(105,108,115,0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(190,180,160,0.9)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    };
    drawTerrainMask();

    // Height grid and labels.
    ctx.fillStyle = 'rgba(220,225,235,0.75)';
    ctx.font = '12.5px system-ui';
    ctx.textAlign = 'right';
    for (let h = 0; h <= maxHeight; h += 2000) {
        const y = yOf(h);
        ctx.fillText(`${h / 1000}`, margin.left - 6, y + 3);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(margin.left, y);
        ctx.lineTo(margin.left + plotW, y);
        ctx.stroke();
    }
    ctx.save();
    ctx.translate(12, margin.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('geometric height km MSL', 0, 0);
    ctx.restore();

    ctx.textAlign = 'center';
    const xTickCount = compact ? 4 : 5;
    for (let i = 0; i < xTickCount; i++) {
        const f = i / (xTickCount - 1);
        ctx.fillText(`${(totalKm * f).toFixed(0)} km`, margin.left + f * plotW, margin.top + plotH + 18);
    }

    // Variable color bar.
    const spec =
        variable === 't'
            ? { min: -60, max: 30, title: 'T °C', labels: [30, 0, -60] }
            : variable === 'rh'
              ? { min: 0, max: 105, title: 'RH %', labels: [105, 80, 40, 0] }
              : { min: 0, max: 100, title: 'cloud %', labels: [100, 50, 0] };
    const barX = margin.left + plotW + 18;
    const barW = 10;
    for (let i = 0; i < 100; i++) {
        const value = spec.max - ((spec.max - spec.min) * i) / 99;
        ctx.fillStyle = color(value);
        ctx.fillRect(barX, margin.top + (i / 100) * plotH, barW, plotH / 100 + 1);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(220,225,235,0.75)';
    for (const label of spec.labels) {
        const y = margin.top + ((spec.max - label) / (spec.max - spec.min)) * plotH;
        ctx.fillText(`${label}`, barX + barW + 4, y + 3);
    }
    ctx.fillText(spec.title, barX - 2, margin.top - 10);
    ctx.fillText('terrain', margin.left, margin.top - 10);

    // Default viewing-angle helper lines from the 0 km ground point.
    if (section.points.length > 0) {
        const originZ = section.points[0].elevation;
        if (originZ <= maxHeight) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(margin.left, margin.top, plotW, plotH);
            ctx.clip();
            // Keep the guides below the fire rays in the z-order.
            ctx.strokeStyle = 'rgba(115,120,130,0.72)';
            ctx.lineWidth = 0.55;
            ctx.setLineDash([3, 2]);
            for (const angle of VIEW_ANGLES_DEG) {
                ctx.beginPath();
                let started = false;
                for (let x = 0; x <= totalKm; x += 2) {
                    const z = viewHeightM(originZ, angle, x);
                    if (!Number.isFinite(z) || z > maxHeight) break;
                    if (!started) {
                        ctx.moveTo(xOf(0), yOf(z));
                        started = true;
                    } else {
                        ctx.lineTo(xOf(x), yOf(z));
                    }
                }
                if (started) ctx.stroke();
            }
            ctx.setLineDash([]);
            ctx.restore();
        }
    }

    if (showFireRays && fireCloud) {
        const glow =
            fireCloud.glows.find(g => g.rowIndex === selectedCloudLayer) ??
            fireCloud.glows[0];
        if (glow) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(margin.left, margin.top, plotW, plotH);
            ctx.clip();
            const rays = glowSeries.length > 0 ? glowSeries : glow.rays;
            for (let i = 0; i < rays.length; i++) {
                const ray = rays[i];
                const latest = i === rays.length - 1;
                ctx.globalAlpha = rayDisplayAlpha(ray.rgb, latest);
                ctx.strokeStyle = ray.css;
                ctx.lineWidth = (latest ? 1.6 : 1) * 1.2;
                ctx.beginPath();
                ray.points.forEach((point, j) => {
                    const x = xOf(point.x);
                    const y = yOf(point.z);
                    if (j === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                });
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
            // The selected parabola family starts exactly at this cloud base.
            ctx.beginPath();
            ctx.arc(xOf(0) + 4, yOf(glow.baseZ), 5, 0, Math.PI * 2);
            ctx.fillStyle = glow.css;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
        }
    }

    // Rays must pass behind terrain: re-apply the terrain mask above them.
    if (showFireRays && fireCloud) {
        drawTerrainMask();
    }

    if (selectedDistanceKm !== null) {
        const x = xOf(selectedDistanceKm);
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, margin.top);
        ctx.lineTo(x, margin.top + plotH);
        ctx.stroke();
        ctx.restore();
    }
};

/** Browser wrapper: owns canvas backing-store sizing and DPR. */
export const renderCrossSection = (
    canvas: HTMLCanvasElement,
    options: CrossSectionRenderOptions,
): void => {
    if (!options.section) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawCrossSection(ctx, rect.width, rect.height, options);
};
