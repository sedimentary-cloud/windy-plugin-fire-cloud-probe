<script lang="ts">
    import { createEventDispatcher, onDestroy } from 'svelte';
    import HabitIcon from './HabitIcon.svelte';
    import SectionPanel from './SectionPanel.svelte';
    import SpectralSeriesChart from './SpectralSeriesChart.svelte';
    import { rgbToHex } from '../lib/color';
    import { fitBlackbodyTemperature } from '../lib/blackbodyFit';
    import type { CloudTableRow } from '../lib/cloudTable';
    import { cloudGenusLabel } from '../lib/cloudGenus';
    import { habitLabel, habitSubLabel } from '../lib/habitLabel';
    import { spectralFeatureAt } from '../lib/spectralFeatures';
    import { t } from '../lib/i18n';
    import { buildFirePalette } from '../lib/firePalette';
    import {
        rayVertexKm,
        SOLAR_SPECTRUM,
        WAVELENGTHS,
        type AerosolOptions,
        type FireCloudResult,
        type FireRay,
    } from '../lib/fireCloud';
    import type { SunEventChoice } from '../lib/fireGlow';
    import {
        formatFullTime,
        formatSunTime,
        spectrumAreaPath,
        spectrumPolyline,
    } from '../lib/format';

    export let cloudTable: CloudTableRow[] = [];
    export let fireCloud: FireCloudResult | null = null;
    export let glowSeries: FireRay[] = [];
    export let selectedCloudLayer: number | null = null;
    export let selectedGlowEvent: SunEventChoice | null = null;
    export let aerosol: AerosolOptions;
    export let showFireRays = false;
    export let hasSection = false;
    export let loading = false;

    const dispatch = createEventDispatcher<{ selectlayer: number }>();

    const selectLayer = (index: number) => dispatch('selectlayer', index);
    const tempLabel = (value: number): string =>
        Number.isFinite(value) ? `${value.toFixed(1)}℃` : '–';
    const onCardKeydown = (event: KeyboardEvent, index: number) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        selectLayer(index);
    };

    const sunEventLabel = (type: SunEventChoice['type']): string =>
        type === 'sunrise' ? t('日出') : t('日落');

    const onSpectrumPointer = (event: PointerEvent) => {
        const svg = event.currentTarget as SVGSVGElement | null;
        if (!svg || !detailRay) return;
        const rect = svg.getBoundingClientRect();
        if (rect.width <= 0) return;
        const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const index = Math.round(fraction * (WAVELENGTHS.length - 1));
        spectrumHover = { index, x: fraction * 280 };
    };

    let selectedGlowIndex: number | null = null;
    let spectrumHover: { index: number; x: number } | null = null;
    let lastDetailRay: FireRay | null = null;
    let lastGlowSeries: FireRay[] | null = null;
    let selectedPaletteIndex: number | null = null;
    let hoveredPaletteIndex: number | null = null;
    let copiedPaletteHex = '';
    let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

    // A new ray series always opens on its first colour block. Keep the
    // user's click selection until the series itself changes.
    $: if (glowSeries !== lastGlowSeries) {
        lastGlowSeries = glowSeries;
        selectedGlowIndex = glowSeries.length > 0 ? 0 : null;
    }
    $: if (selectedGlowIndex !== null && selectedGlowIndex >= glowSeries.length) {
        selectedGlowIndex = null;
    }
    $: selectedGlowRay =
        selectedGlowIndex !== null ? (glowSeries[selectedGlowIndex] ?? null) : null;
    $: selectedCloudRow =
        selectedCloudLayer !== null
            ? (cloudTable.find(row => row.index === selectedCloudLayer) ?? null)
            : null;
    // GLOW selection wins; otherwise use the selected layer's primary ray.
    // This fallback also covers a cloud-free manual ray (rowIndex -1).
    $: detailRay =
        selectedGlowRay ??
        fireCloud?.glows.find(glow => glow.rowIndex === selectedCloudLayer)?.primary ??
        fireCloud?.glows[0]?.primary ??
        null;
    $: detailLabel =
        cloudTable.length === 0
            ? t('手动光路')
            : selectedCloudRow
              ? cloudGenusLabel(selectedCloudRow.genus)
              : '';
    $: selectedPalette = detailRay
        ? buildFirePalette(detailRay.spectrum, detailRay.elevation, aerosol)
        : null;
    $: blackbodyTemperature = detailRay
        ? fitBlackbodyTemperature(detailRay.spectrum)
        : 0;
    $: if (detailRay !== lastDetailRay) {
        lastDetailRay = detailRay;
        spectrumHover = null;
    }
    $: spectrumHoverValue =
        spectrumHover && detailRay
            ? (() => {
                  const intensity = detailRay.spectrum[spectrumHover.index] ?? 0;
                  const incident = SOLAR_SPECTRUM[spectrumHover.index] ?? 0;
                  const nm = WAVELENGTHS[spectrumHover.index] ?? 0;
                  return {
                      nm,
                      intensity,
                      ratio: incident > 0 ? intensity / incident : 0,
                      feature: spectralFeatureAt(nm),
                  };
              })()
            : null;
    $: manualGlowSeries = glowSeries.length > 0 && glowSeries[0].time === null;
    $: if (!selectedPalette) selectedPaletteIndex = null;
    $: selectedPaletteCell =
        selectedPalette && selectedPaletteIndex !== null
            ? (selectedPalette.cells[selectedPaletteIndex] ?? null)
            : null;
    $: hoveredPaletteCell =
        selectedPalette && hoveredPaletteIndex !== null
            ? (selectedPalette.cells[hoveredPaletteIndex] ?? null)
            : null;

    const copyPaletteColor = (hex: string, index: number) => {
        selectedPaletteIndex = index;
        const done = () => {
            copiedPaletteHex = hex;
            if (copyResetTimer !== null) clearTimeout(copyResetTimer);
            copyResetTimer = setTimeout(() => {
                copiedPaletteHex = '';
                copyResetTimer = null;
            }, 1600);
        };
        const fallback = () => {
            const area = document.createElement('textarea');
            area.value = hex;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            try {
                document.execCommand('copy');
                done();
            } finally {
                area.remove();
            }
        };
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(hex).then(done).catch(fallback);
        } else {
            fallback();
        }
    };

    onDestroy(() => {
        if (copyResetTimer !== null) clearTimeout(copyResetTimer);
    });
</script>

    {#if cloudTable.length > 0 || (showFireRays && detailRay) || (hasSection && cloudTable.length === 0)}
        <div class="fire-table">
            {#if loading}
                <div class="cloud-loading" role="status" aria-live="polite">{t('加载中…')}</div>
            {/if}
            <div class="cloud-cards">
                {#if cloudTable.length === 0}
                    <div class="cloud-empty" role="status">
                        <b>{t('未识别到云层')}</b>
                        <span>{t('当前 0 km 探空没有满足云带阈值的层')}</span>
                    </div>
                {/if}
                {#each cloudTable as row}
                    {@const visibleHabits = row.habitTypes.filter(
                        habit => habit.broad !== 'uncertain',
                    )}
                    <div
                        class="cloud-card"
                        class:selected={selectedCloudLayer === row.index}
                        role="button"
                        tabindex="0"
                        aria-pressed={selectedCloudLayer === row.index}
                        aria-label={t('{genus}，云量 {cloud}%，{state}', {
                            genus: cloudGenusLabel(row.genus),
                            cloud: row.maxCloud.toFixed(0),
                            state: t(selectedCloudLayer === row.index ? '已选中' : '选择该层'),
                        })}
                        on:click={() => selectLayer(row.index)}
                        on:keydown={event => onCardKeydown(event, row.index)}
                    >
                        <div class="card-summary">
                            <span
                                class="layer-pick"
                                class:on={selectedCloudLayer === row.index}
                                aria-hidden="true"
                            >
                                {t(selectedCloudLayer === row.index ? '已选' : '追踪')}
                            </span>
                            <div class="card-type">
                                <b>{cloudGenusLabel(row.genus)}</b>
                            </div>
                            <div class="card-cloud">
                                <span>{t('云量')}</span>
                                <b>{row.maxCloud.toFixed(0)}%</b>
                            </div>
                            <div class="card-facts">
                                <div class="card-fact">
                                    <span>{t('云底')}</span>
                                    <b>{(row.baseZ / 1000).toFixed(1)}km / {tempLabel(row.baseTempC)}</b>
                                </div>
                                <div class="card-fact">
                                    <span>{t('云顶')}</span>
                                    <b>{(row.topZ / 1000).toFixed(1)}km / {tempLabel(row.topTempC)}</b>
                                </div>
                                <div class="card-fact">
                                    <span>{t('厚度')}</span>
                                    <b>{row.thickness.toFixed(0)} m</b>
                                </div>
                                <div class="card-fact">
                                    <span>{t('不稳定')}</span>
                                    <b>
                                        {row.unstableFraction === null
                                            ? '–'
                                            : `${(row.unstableFraction * 100).toFixed(0)}%`}
                                    </b>
                                </div>
                            </div>
                        </div>

                        {#if selectedCloudLayer === row.index && visibleHabits.length > 0}
                            <div class="habit-stack">
                                <div class="habit-stack-title">{t('检测到的主要冰晶形态')}</div>
                                <div class="habit-list">
                                    {#each visibleHabits as habit}
                                        <div
                                            class="habit-row"
                                            title={t('{genus} · {low}–{high} m AGL · 在该层中检测到 {p}%', {
                                                genus: habitLabel(habit.broad),
                                                low: habit.lowZ.toFixed(0),
                                                high: habit.highZ.toFixed(0),
                                                p: (habit.thickness / Math.max(1, row.thickness) * 100).toFixed(0),
                                            })}
                                        >
                                            <HabitIcon broad={habit.broad} />
                                            <div class="habit-name">
                                                <b>
                                                    {habitLabel(habit.broad)}
                                                    {#if habit.subs.length > 0}
                                                        <span class="habit-detail">
                                                            {t('（{subs}）', {
                                                                subs: habit.subs
                                                                    .map(habitSubLabel)
                                                                    .join(t('、')),
                                                            })}
                                                        </span>
                                                    {/if}
                                                    {#if habit.mixedPhase}
                                                        <span class="mixed">{t('（混合相）')}</span>
                                                    {/if}
                                                </b>
                                            </div>
                                            <span class="habit-range">
                                                {(habit.lowZ / 1000).toFixed(2)}–
                                                {(habit.highZ / 1000).toFixed(2)} km
                                            </span>
                                            <span class="habit-percent">
                                                {(habit.thickness / Math.max(1, row.thickness) * 100).toFixed(0)}%
                                            </span>
                                        </div>
                                    {/each}
                                </div>
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>

            {#if showFireRays && (glowSeries.length > 0 || (detailRay && selectedPalette))}
                <SectionPanel title={t('光路详情')} subtitle={detailLabel} variant="content" prominent>
                {#if glowSeries.length > 0}
                    <SpectralSeriesChart
                        rays={glowSeries}
                        selectedIndex={selectedGlowIndex}
                        on:selectindex={event => (selectedGlowIndex = event.detail)}
                    />
                {/if}
                <div class="glow-series">
                    {#if glowSeries.length > 0}
                    <div class="glow-series-head">
                        <span>
                            {t(manualGlowSeries ? '霞光光路序列' : '霞光时间序列')}
                            {#if !manualGlowSeries}
                                · {selectedGlowEvent ? sunEventLabel(selectedGlowEvent.type) : '—'}
                            {/if}
                        </span>
                        <span>
                            {#if manualGlowSeries}
                                {glowSeries[0].elevation.toFixed(1)}° →
                                {glowSeries[glowSeries.length - 1].elevation.toFixed(1)}°
                            {:else}
                                {formatSunTime(new Date(glowSeries[0].time ?? 0))} →
                                {formatSunTime(new Date(glowSeries[glowSeries.length - 1].time ?? 0))}
                            {/if}
                        </span>
                    </div>
                    <div class="glow-rail">
                        {#each glowSeries as ray, i}
                            <button
                                type="button"
                                class="glow-block"
                                class:selected={selectedGlowIndex === i}
                                style="background:{ray.css}"
                                aria-label={manualGlowSeries
                                    ? t('光路 {elev}°', { elev: ray.elevation.toFixed(1) })
                                    : `GLOW ${formatFullTime(ray.time)}`}
                                title={manualGlowSeries
                                    ? t('高度角 {elev}° · 顶点 {vertex} km · τa {tau}', {
                                          elev: ray.elevation.toFixed(1),
                                          vertex: rayVertexKm(ray.elevation, ray.points[0]?.z ?? 0).toFixed(0),
                                          tau: ray.tauAerosol.toFixed(2),
                                      })
                                    : t('{time} · 0 km 太阳高度角 {elev}° · 顶点 {vertex} km · τa {tau}', {
                                          time: formatSunTime(new Date(ray.time ?? 0)),
                                          elev: ray.elevation.toFixed(1),
                                          vertex: rayVertexKm(ray.elevation, ray.points[0]?.z ?? 0).toFixed(0),
                                          tau: ray.tauAerosol.toFixed(2),
                                      })}
                                on:click={() => (selectedGlowIndex = i)}
                            ></button>
                        {/each}
                    </div>
                    <div class="glow-axis">
                        {#each [0, 1, 2, 3, 4] as tick}
                            <span>
                                {#if manualGlowSeries}
                                    {glowSeries[
                                        Math.round((tick * (glowSeries.length - 1)) / 4)
                                    ].elevation.toFixed(1)}°
                                {:else}
                                    {formatSunTime(
                                        new Date(
                                            glowSeries[
                                                Math.round((tick * (glowSeries.length - 1)) / 4)
                                            ].time ?? 0,
                                        ),
                                    )}
                                {/if}
                            </span>
                        {/each}
                    </div>
                    {/if}

                    {#if detailRay && selectedPalette}
                        {@const selectedHex = rgbToHex(detailRay.rgb)}
                        <div class="glow-detail">
                            <div class="glow-detail-head">
                                <span
                                    class="detail-swatch"
                                    style="background:{detailRay.css}"
                                ></span>
                                <b>{detailRay.time !== null ? formatFullTime(detailRay.time) : t('手动光路')}</b>
                                <span class="hex">#{selectedHex}</span>
                                <span>{t('0 km 太阳高度角 {elev}°', { elev: detailRay.elevation.toFixed(1) })}</span>
                                <span>{t('顶点 {vertex} km', { vertex: rayVertexKm(detailRay.elevation, detailRay.points[0]?.z ?? 0).toFixed(0) })}</span>
                                <span>τc {detailRay.tauCloud.toFixed(2)}</span>
                                <span>τa {detailRay.tauAerosol.toFixed(2)}</span>
                                {#if detailRay.blocked}
                                    <span class="blocked">{t('被遮挡')}</span>
                                {/if}
                            </div>

                            <div class="glow-detail-grid">
                                <div class="spectrum-box">
                                    <div class="detail-title">{t('云底光谱')}</div>
                                    <div class="spectrum-plot">
                                    <svg
                                        viewBox="0 0 280 64"
                                        preserveAspectRatio="none"
                                        on:pointermove={onSpectrumPointer}
                                        on:pointerdown={onSpectrumPointer}
                                        on:pointerleave={() => (spectrumHover = null)}
                                    >
                                        <defs>
                                            <linearGradient
                                                id="cloud-spectrum-rainbow"
                                                x1="0"
                                                y1="0"
                                                x2="1"
                                                y2="0"
                                            >
                                                <stop offset="0%" stop-color="#7c3aed" />
                                                <stop offset="13%" stop-color="#4f46e5" />
                                                <stop offset="27%" stop-color="#2563eb" />
                                                <stop offset="37%" stop-color="#06b6d4" />
                                                <stop offset="47%" stop-color="#22c55e" />
                                                <stop offset="57%" stop-color="#eab308" />
                                                <stop offset="67%" stop-color="#f97316" />
                                                <stop offset="80%" stop-color="#ef4444" />
                                                <stop offset="100%" stop-color="#b91c1c" />
                                            </linearGradient>
                                        </defs>
                                        <path
                                            d={spectrumAreaPath(detailRay.spectrum)}
                                            fill="url(#cloud-spectrum-rainbow)"
                                            opacity="0.28"
                                        />
                                        {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                            <line
                                                x1="0"
                                                x2="280"
                                                y1={f * 64}
                                                y2={f * 64}
                                                stroke="rgba(255,255,255,0.12)"
                                                stroke-width="0.6"
                                            />
                                        {/each}
                                        {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                            <line
                                                x1={f * 280}
                                                x2={f * 280}
                                                y1="0"
                                                y2="64"
                                                stroke="rgba(255,255,255,0.09)"
                                                stroke-width="0.6"
                                            />
                                        {/each}
                                        {#if spectrumHover}
                                            <line
                                                class="spectrum-cursor"
                                                x1={spectrumHover.x}
                                                x2={spectrumHover.x}
                                                y1="0"
                                                y2="64"
                                            />
                                        {/if}
                                        <polyline
                                            points={spectrumPolyline(detailRay.spectrum)}
                                            fill="none"
                                            stroke="#ffcf87"
                                            stroke-width="1.3"
                                        />
                                    </svg>
                                    <div class="spectrum-bb" title={t('黑体辐射温度')}>
                                        T_bb = {blackbodyTemperature} K
                                    </div>
                                    {#if spectrumHoverValue}
                                        <div class="spectrum-hover">
                                            <b>{spectrumHoverValue.nm} nm</b>
                                            {#if spectrumHoverValue.feature}
                                                <span
                                                    class:line={spectrumHoverValue.feature.kind === 'line'}
                                                    class:band={spectrumHoverValue.feature.kind === 'band'}
                                                >{t(spectrumHoverValue.feature.label)}</span>
                                            {/if}
                                            <span>I = {spectrumHoverValue.intensity.toPrecision(3)}</span>
                                            <span>I/I₀ = {spectrumHoverValue.ratio < 0.01 && spectrumHoverValue.ratio > 0
                                                ? spectrumHoverValue.ratio.toExponential(2)
                                                : spectrumHoverValue.ratio.toFixed(3)}</span>
                                        </div>
                                    {/if}
                                    </div>
                                    <div class="spectrum-axis">
                                        <span>400 nm</span><span>550</span><span>700</span>
                                    </div>
                                </div>

                                <div class="palette-box">
                                    <div class="detail-title">
                                        {t('火烧云调色盘 · 太阳 ↔ 天空')}
                                        · {t('天空 {level}%', { level: (selectedPalette.skyLevel * 100).toFixed(0) })}
                                    </div>
                                    <div
                                        class="palette-grid"
                                        style={`grid-template-columns:repeat(${selectedPalette.columns},1fr)`}
                                    >
                                        {#each selectedPalette.cells as cell, index}
                                            <button
                                                type="button"
                                                class="palette-cell"
                                                class:selected={selectedPaletteIndex === index}
                                                style="background:{cell.css}"
                                                aria-label={t('调色盘格 {hex}', { hex: cell.hex })}
                                                title={t('太阳 {sun}% · 天空 {sky}% · 霾 {haze}% · {hex} · 点击复制', {
                                                    sun: ((1 - cell.skyMix) * 100).toFixed(0),
                                                    sky: (cell.skyMix * 100).toFixed(0),
                                                    haze: (cell.haze * 100).toFixed(0),
                                                    hex: cell.hex,
                                                })}
                                                on:click={() => copyPaletteColor(cell.hex, index)}
                                                on:mouseenter={() => (hoveredPaletteIndex = index)}
                                                on:mouseleave={() => (hoveredPaletteIndex = null)}
                                            ></button>
                                        {/each}
                                    </div>
                                    <div class="palette-axis">
                                        <span>{t('纯太阳')}</span><span>{t('天空')}</span>
                                        <span>{t('霾 ↓')}</span>
                                    </div>

                                    {#if hoveredPaletteCell}
                                        <div class="palette-hover-preview" style="background:{hoveredPaletteCell.css}">
                                            <span class="preview-label">
                                                {t('太阳 {sun}% · 天空 {sky}% · 霾 {haze}% · {hex} · 点击复制', {
                                                    sun: ((1 - hoveredPaletteCell.skyMix) * 100).toFixed(0),
                                                    sky: (hoveredPaletteCell.skyMix * 100).toFixed(0),
                                                    haze: (hoveredPaletteCell.haze * 100).toFixed(0),
                                                    hex: hoveredPaletteCell.hex,
                                                })}
                                            </span>
                                        </div>
                                    {/if}

                                    {#if selectedPaletteCell}
                                        <div class="palette-detail">
                                            <div class="palette-detail-head">
                                                <span
                                                    class="detail-swatch"
                                                    style="background:{selectedPaletteCell.css}"
                                                ></span>
                                                <b>{selectedPaletteCell.hex}</b>
                                                <span>
                                                    {t('太阳 {sun}%', { sun: ((1 - selectedPaletteCell.skyMix) * 100).toFixed(0) })}
                                                    · {t('天空 {sky}%', { sky: (selectedPaletteCell.skyMix * 100).toFixed(0) })}
                                                </span>
                                                <span>{t('霾 {haze}%', { haze: (selectedPaletteCell.haze * 100).toFixed(0) })}</span>
                                                {#if copiedPaletteHex === selectedPaletteCell.hex}
                                                    <span class="copy-ok">{t('已复制')}</span>
                                                {/if}
                                            </div>
                                            <svg viewBox="0 0 280 52" preserveAspectRatio="none">
                                                <defs>
                                                    <linearGradient
                                                        id="palette-spectrum-rainbow"
                                                        x1="0"
                                                        y1="0"
                                                        x2="1"
                                                        y2="0"
                                                    >
                                                        <stop offset="0%" stop-color="#7c3aed" />
                                                        <stop offset="13%" stop-color="#4f46e5" />
                                                        <stop offset="27%" stop-color="#2563eb" />
                                                        <stop offset="37%" stop-color="#06b6d4" />
                                                        <stop offset="47%" stop-color="#22c55e" />
                                                        <stop offset="57%" stop-color="#eab308" />
                                                        <stop offset="67%" stop-color="#f97316" />
                                                        <stop offset="80%" stop-color="#ef4444" />
                                                        <stop offset="100%" stop-color="#b91c1c" />
                                                    </linearGradient>
                                                </defs>
                                                <path
                                                    d={spectrumAreaPath(selectedPaletteCell.spectrum, 280, 52)}
                                                    fill="url(#palette-spectrum-rainbow)"
                                                    opacity="0.28"
                                                />
                                                {#each [0, 0.5, 1] as f}
                                                    <line
                                                        x1="0"
                                                        x2="280"
                                                        y1={f * 52}
                                                        y2={f * 52}
                                                        stroke="rgba(255,255,255,0.12)"
                                                        stroke-width="0.6"
                                                    />
                                                {/each}
                                                {#each [0, 0.25, 0.5, 0.75, 1] as f}
                                                    <line
                                                        x1={f * 280}
                                                        x2={f * 280}
                                                        y1="0"
                                                        y2="52"
                                                        stroke="rgba(255,255,255,0.09)"
                                                        stroke-width="0.6"
                                                    />
                                                {/each}
                                                <polyline
                                                    points={spectrumPolyline(selectedPaletteCell.spectrum, 280, 52)}
                                                    fill="none"
                                                    stroke="#ffcf87"
                                                    stroke-width="1.2"
                                                />
                                            </svg>
                                            <div class="spectrum-axis">
                                                <span>400 nm</span><span>550</span><span>700</span>
                                            </div>
                                            {#if selectedPaletteCell.haze > 0}
                                                <div class="palette-note">
                                                    {t('光谱包含平坦灰霾近似')}
                                                </div>
                                            {/if}
                                        </div>
                                    {/if}
                                </div>
                            </div>
                        </div>
                    {/if}
                </div>
                </SectionPanel>
            {/if}
        </div>
    {/if}


<style lang="less">
    .fire-table {
        position: relative;
        margin-top: 12px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .cloud-loading {
        position: absolute;
        inset: 0;
        z-index: 3;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 6px;
        background: rgba(20, 24, 30, 0.55);
        backdrop-filter: blur(1px);
        -webkit-backdrop-filter: blur(1px);
        color: #ffcf87;
        font-size: 15px;
        pointer-events: auto;
    }

    .cloud-cards {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .cloud-empty {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 9px 10px;
        border: 1px dashed rgba(255, 255, 255, 0.16);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.018);
        color: rgba(230, 233, 239, 0.55);
    }

    .cloud-empty b {
        color: rgba(230, 233, 239, 0.72);
        font-size: 13px;
        font-weight: 600;
    }

    .cloud-empty span {
        font-size: 11px;
        opacity: 0.55;
    }

    .cloud-card {
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.035);
        padding: 7px 9px;
        min-width: 0;
        cursor: pointer;

        &:focus-visible {
            outline: 2px solid rgba(255, 207, 135, 0.75);
            outline-offset: 1px;
        }

        &.selected {
            border-color: rgba(255, 207, 135, 0.65);
            background: rgba(255, 207, 135, 0.06);
        }
    }

    .card-summary {
        display: grid;
        grid-template-columns: auto minmax(150px, 1.2fr) 96px minmax(340px, 2fr);
        align-items: center;
        gap: 10px;
        min-width: 0;
    }

    .card-type {
        min-width: 0;

        b {
            display: block;
            font-size: 21px;
            line-height: 1.1;
        }
    }

    .card-cloud {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0;
        justify-self: stretch;
        padding: 0 10px;
        border-left: 1px solid rgba(255, 255, 255, 0.08);

        b {
            font-size: 16.875px;
            font-weight: 700;
            line-height: 1.2;
            color: #ffcf87;
        }

        span {
            margin-bottom: 1px;
            color: rgba(255, 255, 255, 0.42);
            font-size: 11.25px;
            font-weight: 400;
            letter-spacing: 0.04em;
            white-space: nowrap;
        }
    }

    .card-facts {
        display: grid;
        grid-template-columns: 1.2fr 1.2fr 0.8fr 0.8fr;
        min-width: 0;
        padding-left: 10px;
        border-left: 1px solid rgba(255, 255, 255, 0.08);
    }

    .card-fact {
        min-width: 0;
        padding: 0 8px;
        text-align: center;
        border-left: 1px solid rgba(255, 255, 255, 0.08);

        &:first-child {
            border-left: 0;
        }

        span {
            display: block;
            font-size: 11.25px;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            opacity: 0.42;
            margin-bottom: 1px;
            text-align: center;
        }

        b {
            display: block;
            font-size: 16.875px;
            font-weight: 500;
            white-space: normal;
            line-height: 1.2;
            text-align: center;
        }
    }

    @media (max-width: 720px) {
        .card-summary {
            grid-template-columns: auto minmax(0, 1fr) auto;
            grid-template-areas:
                'pick type cloud'
                'facts facts facts';
            gap: 4px 8px;
        }

        .layer-pick {
            grid-area: pick;
        }

        .card-type {
            grid-area: type;
        }

        .card-cloud {
            grid-area: cloud;
        }

        .card-facts {
            grid-area: facts;
            padding-top: 5px;
            padding-left: 0;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }
    }

    @container (max-width: 560px) {
        .card-facts {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .card-fact {
            padding: 4px 6px;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 0;
        }

        .card-fact:nth-child(even) {
            border-left: 1px solid rgba(255, 255, 255, 0.08);
        }

        .card-fact:nth-child(-n + 2) {
            border-top: 0;
        }
    }

    .habit-stack {
        margin-top: 7px;
        padding-top: 6px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .habit-stack-title {
        font-size: 12.5px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.42;
        margin-bottom: 4px;
    }

    .habit-list {
        display: flex;
        flex-direction: column;
    }

    .habit-row {
        display: grid;
        grid-template-columns: 30px minmax(0, 1fr) auto 44px;
        align-items: center;
        gap: 8px;
        min-width: 0;
        padding: 6px 0;

        :global(svg) {
            width: 30px;
            height: 30px;
        }
    }

    .habit-row + .habit-row {
        border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .habit-name {
        min-width: 0;

        b {
            display: block;
            font-size: 16.8px;
            font-weight: 600;
            white-space: normal;
            overflow-wrap: anywhere;
            line-height: 1.2;
        }

        .habit-detail {
            color: rgba(255, 255, 255, 0.5);
            font-size: 13.2px;
            font-weight: 400;
        }

        .mixed {
            display: inline;
            font-size: 0.72em;
            font-weight: 400;
            color: #ffcf87;
            opacity: 0.7;
            white-space: nowrap;
        }
    }

    .habit-range {
        color: rgba(255, 255, 255, 0.45);
        font-size: 12.6px;
        text-align: center;
        white-space: nowrap;
    }

    .habit-percent {
        color: rgba(255, 255, 255, 0.6);
        font-size: 12.6px;
        text-align: center;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .layer-pick {
        display: inline-flex;
        align-items: center;
        height: 20px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 9px;
        background: transparent;
        color: inherit;
        font-size: 11.25px;
        padding: 1px 6px;
        opacity: 0.55;
        white-space: nowrap;

        &.on {
            opacity: 1;
            border-color: #ffcf87;
            background: rgba(255, 207, 135, 0.15);
            color: #ffcf87;
        }
    }

    .glow-series {
        margin-top: 4px;
    }

    .glow-series-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        font-size: 14px;
        line-height: 1.3;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        opacity: 0.5;
        margin-bottom: 4px;
    }

    .glow-rail {
        display: flex;
        width: 100%;
        height: 24px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.16);
    }

    .glow-block {
        flex: 1 1 0;
        height: 100%;
        min-width: 0;
        padding: 0;
        border-radius: 0;
        border: 0;
        border-right: 1px solid rgba(255, 255, 255, 0.18);
        cursor: pointer;

        &:last-child {
            border-right: 0;
        }

        &.selected {
            outline: 2px solid #ffffff;
            outline-offset: -2px;
            z-index: 1;
        }

        &:focus-visible {
            outline: 2px solid #ffcf87;
            outline-offset: -2px;
        }
    }

    .glow-detail {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 12.6px;
    }

    .glow-detail-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
        opacity: 0.85;

        b {
            font-size: 13.8px;
            font-weight: 600;
        }

        .hex {
            font-family: ui-monospace, monospace;
            font-size: 12.6px;
            color: #ffcf87;
        }

        .blocked {
            color: #ff8a8a;
            text-transform: uppercase;
            font-size: 10.8px;
        }
    }

    .detail-swatch {
        width: 24px;
        height: 14px;
        border: 1px solid rgba(255, 255, 255, 0.35);
    }

    .glow-detail-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 12px;
        align-items: stretch;
    }

    .spectrum-box {
        display: flex;
        flex-direction: column;
    }

    .detail-title {
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        opacity: 0.58;
        margin-bottom: 4px;
    }

    .spectrum-plot {
        position: relative;
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
    }

    .spectrum-box svg {
        display: block;
        width: 100%;
        flex: 1 1 auto;
        min-height: 92px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.07);
    }

    .spectrum-cursor {
        stroke: rgba(255, 255, 255, 0.55);
        stroke-width: 0.8;
        stroke-dasharray: 2 2;
    }

    .spectrum-hover {
        position: absolute;
        right: 6px;
        bottom: 5px;
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 3px 6px;
        color: var(--tooltip-text, #e6e9ef);
        background: var(--tooltip-bg, rgba(16, 18, 22, 0.94));
        border: 1px solid var(--tooltip-border, rgba(255, 255, 255, 0.18));
        border-radius: var(--tooltip-radius, 4px);
        font-family: var(--tooltip-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
        max-width: 220px;
        font-size: 10.925px;
        line-height: 1.35;
        pointer-events: none;
        white-space: normal;

        b {
            color: #ffffff;
            font-weight: 500;
        }

        span {
            color: var(--tooltip-muted, #b8c2d0);
        }

        span.line {
            color: #ffcf87;
        }

        span.band {
            color: #8fd8fb;
        }
    }

    .spectrum-bb {
        position: absolute;
        top: 5px;
        left: 6px;
        padding: 2px 6px;
        color: var(--tooltip-text, #e6e9ef);
        background: var(--tooltip-bg, rgba(16, 18, 22, 0.94));
        border: 1px solid var(--tooltip-border, rgba(255, 255, 255, 0.18));
        border-radius: var(--tooltip-radius, 4px);
        font-family: var(--tooltip-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 10px;
        line-height: 1.4;
        pointer-events: none;
        white-space: nowrap;
    }

    .spectrum-axis,
    .palette-axis {
        display: flex;
        justify-content: space-between;
        gap: 6px;
        font-size: 9.6px;
        opacity: 0.45;
        margin-top: 2px;
    }

    .palette-grid {
        display: grid;
        width: 100%;
        gap: 1px;
        background: rgba(255, 255, 255, 0.12);
    }

    .palette-cell {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 1;
        min-width: 0;
        padding: 0;
        border: 0;
        cursor: pointer;

        &.selected {
            outline: 2px solid #ffffff;
            outline-offset: -2px;
            z-index: 1;
        }

        &:focus-visible {
            outline: 2px solid #ffcf87;
            outline-offset: -2px;
        }
    }

    .palette-detail {
        margin-top: 5px;
        padding-top: 5px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 11.4px;
    }

    .palette-detail-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 3px;
        opacity: 0.85;

        b {
            font-family: ui-monospace, monospace;
            color: #ffcf87;
            font-size: 12px;
        }
    }

    .palette-detail svg {
        display: block;
        width: 100%;
        height: 52px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.07);
    }

    .palette-hover-preview {
        display: flex;
        align-items: flex-end;
        width: 100%;
        height: 40px;
        margin-top: 5px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        background-clip: padding-box;
    }

    .preview-label {
        margin: 3px;
        padding: 2px 4px;
        background: rgba(0, 0, 0, 0.58);
        color: #ffffff;
        font-size: 10.8px;
        line-height: 1.3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: calc(100% - 6px);
    }

    .copy-ok {
        color: #8fe3a3;
        font-size: 10.8px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
    }

    .palette-note {
        margin-top: 2px;
        font-size: 9.6px;
        opacity: 0.4;
    }

    @media (max-width: 620px) {
        .glow-detail-grid {
            grid-template-columns: 1fr;
        }
    }

    .glow-axis {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin-top: 3px;
        font-size: 12.5px;
        line-height: 1.3;
        opacity: 0.45;
    }

</style>
