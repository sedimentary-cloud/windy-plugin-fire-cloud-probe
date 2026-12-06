<script lang="ts">
    import Hodograph from './Hodograph.svelte';
    import SkewT from './SkewT.svelte';
    import SectionPanel from './SectionPanel.svelte';
    import { fmt, formatLat, formatLon } from '../lib/format';
    import { profileFromCrossPoint } from '../lib/profileFromPoint';
    import { t } from '../lib/i18n';
    import { stabilityMarginKPerKm } from '../lib/stability';
    import {
        buildCustomParcel,
        bunkersMotion,
        computeParcels,
        deriveMetrics,
        heightAtPressure,
        toSpeedDir,
        type Wind,
    } from '../lib/thermo';
    import type { CrossSection, CrossPoint } from '../lib/crossSection';
    import type { Profile } from '../lib/profile';

    export let section: CrossSection | null = null;
    export let selectedDistanceKm: number | null = null;
    export let validDateLabel = '';
    export let validTimeLabel = '';
    export let resetToken = 0;
    export let loading = false;

    const nearestPointIndex = (points: CrossPoint[], distanceKm: number): number | null => {
        if (points.length === 0) return null;
        let best = 0;
        let diff = Number.POSITIVE_INFINITY;
        for (let i = 0; i < points.length; i++) {
            const d = Math.abs(points[i].distanceKm - distanceKm);
            if (d < diff) {
                diff = d;
                best = i;
            }
        }
        return best;
    };

    let selectedIndex: number | null = null;
    let selectedProfile: Profile | null = null;
    let selectedParcels: ReturnType<typeof computeParcels> = [];
    let selectedLclP: number | undefined;
    let selectedLclZ = NaN;
    let customPick: { p: number; t: number } | null = null;
    let customParcel: ReturnType<typeof buildCustomParcel> = null;
    let showSb = true;
    let showMu = true;
    let showMl = true;
    let parcelVisibility = { SB: true, MU: true, ML: true };
    let selectedBunkers: ReturnType<typeof bunkersMotion> | null = null;
    let manualMotion: Wind | null = null;
    let selectedMotion: Wind = { u: 0, v: 0 };
    let selectedDerived: ReturnType<typeof deriveMetrics> | null = null;
    let selectedMotionDir = { speed: 0, dir: 0 };

    $: selectedIndex =
        section && selectedDistanceKm !== null
            ? nearestPointIndex(section.points, selectedDistanceKm)
            : null;
    $: selectedProfile =
        section && selectedIndex !== null
            ? profileFromCrossPoint(section.points[selectedIndex])
            : null;
    $: selectedCloudProfile =
        section && selectedIndex !== null
            ? section.points[selectedIndex].levels
                  .filter(level => Number.isFinite(level.p) && Number.isFinite(level.cloud))
                  .map(level => ({
                      p: level.p,
                      cloud: level.cloud,
                      stability: stabilityMarginKPerKm(
                          section.points[selectedIndex].levels,
                          level.z,
                      ),
                  }))
            : [];
    $: selectedParcels =
        selectedProfile && selectedProfile.levels.length >= 3
            ? computeParcels(selectedProfile.levels)
            : [];
    $: selectedLclP = selectedParcels[0]?.lcl;
    $: selectedLclZ =
        selectedProfile && Number.isFinite(selectedLclP)
            ? heightAtPressure(selectedProfile.levels, selectedLclP as number)
            : NaN;
    $: customParcel =
        selectedProfile && customPick
            ? buildCustomParcel(selectedProfile.levels, customPick.p, customPick.t)
            : null;
    $: parcelVisibility = { SB: showSb, MU: showMu, ML: showMl };
    $: selectedBunkers =
        selectedProfile && selectedProfile.levels.length > 1
            ? bunkersMotion(selectedProfile.levels)
            : null;
    $: selectedMotion = manualMotion ?? selectedBunkers?.rm ?? { u: 0, v: 0 };
    $: selectedDerived =
        selectedProfile && selectedProfile.levels.length >= 3
            ? deriveMetrics(selectedProfile.levels, selectedMotion)
            : null;
    $: selectedMotionDir = toSpeedDir(selectedMotion.u, selectedMotion.v);

    // Selecting a new profile resets the custom parcel and manual storm motion.
    let lastProfile: Profile | null = null;
    $: if (selectedProfile !== lastProfile) {
        lastProfile = selectedProfile;
        customPick = null;
        manualMotion = null;
    }

    // A plain canvas click also resets them, even when it lands on the same
    // sampled point (matches the old inline handler).
    let lastResetToken = 0;
    $: if (resetToken !== lastResetToken) {
        lastResetToken = resetToken;
        customPick = null;
        manualMotion = null;
    }
</script>

    {#if selectedProfile && selectedProfile.levels.length > 1}
        <SectionPanel title={t('探空与指标')} variant="content" prominent>
        <div class="skewt-panel">
            <p class="note small valid-line">
                <b>{validDateLabel}</b> <b>{validTimeLabel}</b>
                {#if selectedIndex !== null && section}
                    · {t('已选')} {formatLat(section.points[selectedIndex].lat)}
                    {formatLon(section.points[selectedIndex].lon)} ·
                    {section.points[selectedIndex].distanceKm.toFixed(0)} km
                {/if}
            </p>

            <div class="profile-grid" class:loading>
                <div class="skewt-col">
                    <div class="skewt-wrap">
                        <SkewT
                            profile={selectedProfile}
                            lclP={selectedLclP}
                            parcels={selectedParcels}
                            visible={parcelVisibility}
                            customParcel={customParcel}
                            cloudProfile={selectedCloudProfile}
                            onpick={pick => (customPick = pick)}
                        />
                    </div>

                    {#if selectedParcels.length === 3}
                        <div class="parcel-toggles">
                            <span class="toggle-label">{t('气块')}</span>
                            <button
                                type="button"
                                class="parcel-toggle sb"
                                class:on={showSb}
                                aria-pressed={showSb}
                                title={t('显示或隐藏 {kind} 气块曲线', { kind: 'SB' })}
                                on:click={() => (showSb = !showSb)}
                            >
                                SB
                            </button>
                            <button
                                type="button"
                                class="parcel-toggle mu"
                                class:on={showMu}
                                aria-pressed={showMu}
                                title={t('显示或隐藏 {kind} 气块曲线', { kind: 'MU' })}
                                on:click={() => (showMu = !showMu)}
                            >
                                MU
                            </button>
                            <button
                                type="button"
                                class="parcel-toggle ml"
                                class:on={showMl}
                                aria-pressed={showMl}
                                title={t('显示或隐藏 {kind} 气块曲线', { kind: 'ML' })}
                                on:click={() => (showMl = !showMl)}
                            >
                                ML
                            </button>
                        </div>
                    {/if}

                    {#if customParcel}
                        <div class="custom-parcel">
                            <div class="cp-head">
                                <b>
                                    {t('自定义气块 @ {p} hPa · {t}°C', {
                                        p: customParcel.p.toFixed(0),
                                        t: customParcel.t.toFixed(1),
                                    })}
                                </b>
                                <button class="reset" on:click={() => (customPick = null)}>
                                    {t('清除')}
                                </button>
                            </div>
                            <div class="cp-body">
                                {t('地面 T {t}°C · Td {td}°C · RH {rh}%', {
                                    t: customParcel.surfaceT.toFixed(1),
                                    td: customParcel.surfaceTd.toFixed(1),
                                    rh: customParcel.surfaceRh.toFixed(0),
                                })}
                            </div>
                            <div class="cp-note">
                                {t('T 取自点击位置；湿度取环境 Td。混合比线终止于 LCL（{p} hPa）。', {
                                    p: customParcel.lcl.toFixed(0),
                                })}
                            </div>
                        </div>
                    {/if}

                    <p class="note small">
                        {t('Tw（灰虚线） · 风羽 4/2/20 m/s（CMA）')}
                    </p>
                </div>

                <div class="hodo-col">
                    <div class="hodo-wrap">
                        <Hodograph
                            levels={selectedProfile.levels}
                            motion={selectedMotion}
                            rm={selectedBunkers?.rm ?? null}
                            lm={selectedBunkers?.lm ?? null}
                            onmotionchange={w => (manualMotion = w)}
                        />
                    </div>

                    {#if manualMotion}
                        <button class="reset wide" on:click={() => (manualMotion = null)}>
                            {t('重置风暴移动（Bunkers）')}
                        </button>
                    {/if}

                    <div class="right-metrics">
                        <div class="metrics-header"><span>{t('指数与参数')}</span></div>

                        {#if selectedParcels.length === 3 && (showSb || showMu || showMl)}
                            <div class="metric-group">
                                <div class="group-title">CAPE / CIN</div>
                                <div class="metrics">
                                    {#if showSb}
                                        <div><span>SBCAPE</span><b>{fmt(selectedParcels[0].cape)} J/kg</b></div>
                                        <div><span>SBCIN</span><b>{fmt(selectedParcels[0].cin)} J/kg</b></div>
                                    {/if}
                                    {#if showMu}
                                        <div><span>MUCAPE</span><b>{fmt(selectedParcels[1].cape)} J/kg</b></div>
                                        <div><span>MUCIN</span><b>{fmt(selectedParcels[1].cin)} J/kg</b></div>
                                    {/if}
                                    {#if showMl}
                                        <div><span>MLCAPE</span><b>{fmt(selectedParcels[2].cape)} J/kg</b></div>
                                        <div><span>MLCIN</span><b>{fmt(selectedParcels[2].cin)} J/kg</b></div>
                                    {/if}
                                </div>
                            </div>
                        {/if}

                        <div class="metric-group">
                            <div class="group-title">{t('层结与湿度')}</div>
                            <div class="metrics">
                                <div>
                                    <span>{t('地面气压')}</span>
                                    <b>{fmt(selectedProfile.surfacePressure)} hPa</b>
                                </div>
                                {#if selectedParcels.length === 3}
                                    <div>
                                        <span>LCL</span>
                                        <b>{fmt(selectedLclZ / 1000, 2)} km / {fmt(selectedLclP)} hPa</b>
                                    </div>
                                {/if}
                            </div>
                        </div>

                        {#if selectedDerived}
                            <div class="metric-group">
                                <div class="group-title">{t('风与切变')}</div>
                                <div class="metrics">
                                    <div>
                                        <span>{t('0–1 km 切变')}</span>
                                        <b>{fmt(selectedDerived.shear01Mag, 1)} m/s</b>
                                    </div>
                                    <div>
                                        <span>{t('0–6 km 切变')}</span>
                                        <b>{fmt(selectedDerived.shear06Mag, 1)} m/s</b>
                                    </div>
                                    <div>
                                        <span>SRH 0–1 km</span>
                                        <b>{fmt(selectedDerived.srh01)} m²/s²</b>
                                    </div>
                                    <div>
                                        <span>SRH 0–3 km</span>
                                        <b>{fmt(selectedDerived.srh03)} m²/s²</b>
                                    </div>
                                    <div>
                                        <span>{t('风暴移动')}</span>
                                        <b>
                                            {fmt(selectedMotionDir.speed, 1)} m/s @
                                            {fmt(selectedMotionDir.dir)}°
                                        </b>
                                    </div>
                                    <div>
                                        <span>{t('临界角')}</span>
                                        <b>{fmt(selectedDerived.criticalAngle)}°</b>
                                    </div>
                                </div>
                            </div>
                        {/if}
                    </div>
                </div>
                {#if loading}
                    <div class="sounding-loading" role="status" aria-live="polite">
                        <span class="sounding-spinner" aria-hidden="true"></span>
                        <b>{t('正在更新探空…')}</b>
                    </div>
                {/if}
            </div>
        </div>
        </SectionPanel>
    {/if}

<style lang="less">
    .skewt-panel {
        min-width: 0;
    }

    .profile-grid {
        position: relative;
        display: grid;
        grid-template-columns: 55fr 45fr;
        gap: 10px;
        align-items: start;
    }

    .sounding-loading {
        position: absolute;
        inset: 0;
        z-index: 3;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border-radius: 6px;
        background: rgba(28, 31, 36, 0.62);
        backdrop-filter: blur(1px);
        color: rgba(230, 233, 239, 0.72);
        font-size: 13px;
        letter-spacing: 0.02em;
    }

    .sounding-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.2);
        border-top-color: #ffcf87;
        border-radius: 50%;
        animation: sounding-spin 0.8s linear infinite;
    }

    @keyframes sounding-spin {
        to {
            transform: rotate(360deg);
        }
    }

    .skewt-col,
    .hodo-col {
        min-width: 0;
    }

    .skewt-wrap,
    .hodo-wrap {
        width: 100%;
        border-radius: 6px;
        overflow: hidden;
        background: #1c1f24;
    }

    .hodo-wrap {
        aspect-ratio: 1 / 1;
    }


    .right-metrics {
        margin-top: 8px;
    }

    .custom-parcel {
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 5px;
        padding: 6px 8px;
        margin: 6px 0 8px;
        font-size: 11px;
        background: rgba(255, 255, 255, 0.03);

        .cp-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .cp-body {
            margin-top: 3px;
            opacity: 0.85;
        }

        .cp-note {
            margin-top: 2px;
            font-size: 9px;
            opacity: 0.5;
        }
    }

    .parcel-toggles {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 6px 0 8px;

        .toggle-label {
            font-size: 10px;
            letter-spacing: 0.02em;
            text-transform: uppercase;
            opacity: 0.5;
            margin-right: 2px;
        }

        .parcel-toggle {
            font: inherit;
            font-size: 11px;
            font-weight: 600;
            padding: 2px 11px;
            border-radius: 11px;
            cursor: pointer;
            background: transparent;
            border: 1px solid rgba(255, 255, 255, 0.16);
            color: inherit;
            opacity: 0.42;
            transition:
                opacity 0.12s ease,
                border-color 0.12s ease,
                background 0.12s ease;

            &:hover {
                opacity: 0.8;
            }

            &.on {
                opacity: 1;
            }

            &.sb.on {
                border-color: #ffb84d;
                background: rgba(255, 184, 77, 0.14);
                color: #ffd08a;
            }

            &.mu.on {
                border-color: #d17bff;
                background: rgba(209, 123, 255, 0.14);
                color: #e2b3ff;
            }

            &.ml.on {
                border-color: #7ee787;
                background: rgba(126, 231, 135, 0.13);
                color: #b6f2bc;
            }
        }
    }


    .metrics-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 12.5px;
        font-weight: 600;
        opacity: 0.7;
        margin: 10px 0 2px;
    }

    .metric-group {
        margin-top: 6px;
    }

    .group-title {
        font-size: 10px;
        letter-spacing: 0.02em;
        text-transform: uppercase;
        opacity: 0.45;
        margin-bottom: 1px;
    }

    .metrics {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px 14px;
        font-size: 11px;
        margin: 2px 0 6px;

        div {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px solid rgba(255, 255, 255, 0.07);
            padding: 2px 0;
        }

        span {
            opacity: 0.6;
        }

        b {
            font-weight: 500;
            white-space: nowrap;
        }
    }

    .reset {
        background: transparent;
        color: #8fd8fb;
        border: 1px solid rgba(143, 216, 251, 0.4);
        border-radius: 3px;
        font-size: 10px;
        padding: 2px 6px;
        cursor: pointer;

        &.wide {
            display: block;
            width: 100%;
            margin: 6px 0 10px;
            padding: 6px 8px;
            font-size: 11px;
            text-align: center;
        }
    }

    .valid-line {
        margin: 4px 0 7px;

        b {
            font-size: 14.5px;
            color: #ffffff;
            font-weight: 600;
        }
    }

    .note {
        line-height: 1.5;
        opacity: 0.8;

        &.small {
            font-size: 12.5px;
            opacity: 0.55;
        }
    }
    @container (max-width: 560px) {
        .profile-grid {
            grid-template-columns: minmax(0, 1fr);
        }

    }
    </style>
