<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { t } from '../lib/i18n';
    import {
        CLOUD_OVERLAP_LIMITS,
        CLOUD_PHASE_LIMITS,
        DEFAULT_CLOUD_OVERLAP_POINTS,
        type CloudOverlapPoint,
    } from '../lib/cloudOverlap';

    export let points: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS;
    export let divider = false;

    const dispatch = createEventDispatcher<{
        overlapchange: CloudOverlapPoint[];
    }>();

    const cloneDefaults = (): CloudOverlapPoint[] =>
        DEFAULT_CLOUD_OVERLAP_POINTS.map(point => ({ ...point }));

    const valueOf = (event: Event): number =>
        Number((event.currentTarget as HTMLInputElement).valueAsNumber);

    const update = (
        index: number,
        field: keyof CloudOverlapPoint,
        value: number,
    ) => {
        if (!Number.isFinite(value)) return;
        const next = points.map((point, i) =>
            i === index ? { ...point, [field]: value } : { ...point },
        );
        dispatch('overlapchange', next);
    };

    const remove = (index: number) => {
        dispatch(
            'overlapchange',
            points.filter((_, i) => i !== index).map(point => ({ ...point })),
        );
    };

    const add = () => {
        let tempC = -70;
        let lhKm = 20;
        let lvKm = 2;
        if (points.length > 0) {
            const sorted = [...points].sort((a, b) => a.tempC - b.tempC);
            let bestGap = -1;
            for (let i = 0; i < sorted.length - 1; i++) {
                const gap = sorted[i + 1].tempC - sorted[i].tempC;
                if (gap > bestGap) {
                    bestGap = gap;
                    tempC = (sorted[i].tempC + sorted[i + 1].tempC) / 2;
                    lhKm = (sorted[i].lhKm + sorted[i + 1].lhKm) / 2;
                    lvKm = (sorted[i].lvKm + sorted[i + 1].lvKm) / 2;
                }
            }
        }
        dispatch('overlapchange', [
            ...points.map(point => ({ ...point })),
            {
                tempC: Math.round(tempC),
                lhKm: Number(lhKm.toFixed(1)),
                lvKm: Number(lvKm.toFixed(1)),
            },
        ]);
    };

    const reset = () => dispatch('overlapchange', cloneDefaults());
</script>

<details class="overlap-editor" class:with-divider={divider}>
    <summary>
        <span>{t('云重叠 L(T)')}</span>
        <span class="summary-hint">{points.length} {t('个控制点')} · Lh / Lv</span>
    </summary>
    <p class="hint">
        {t('相关长度（km），按局地温度线性插值。')}
        {t('默认 Lh 从冷端 80 km 变到暖端 10 km，Lv = 2 km；编辑行即可改变温度依赖。')}
    </p>
    <table>
        <thead>
            <tr>
                <th>{t('温度 °C')}</th>
                <th>Lh km</th>
                <th>Lv km</th>
                <th></th>
            </tr>
        </thead>
        <tbody>
            {#each points as point, index}
                <tr>
                    <td>
                        <input
                            type="number"
                            min={CLOUD_PHASE_LIMITS.tempC.min}
                            max={CLOUD_PHASE_LIMITS.tempC.max}
                            step="1"
                            value={point.tempC}
                            on:change={event =>
                                update(index, 'tempC', valueOf(event))}
                            aria-label={t('云重叠温度控制点 {n}', { n: index + 1 })}
                        />
                    </td>
                    <td>
                        <input
                            type="number"
                            min={CLOUD_OVERLAP_LIMITS.lh.min}
                            max={CLOUD_OVERLAP_LIMITS.lh.max}
                            step={CLOUD_OVERLAP_LIMITS.lh.step}
                            value={point.lhKm}
                            on:change={event =>
                                update(index, 'lhKm', valueOf(event))}
                            aria-label={t('水平相关长度控制点 {n}', { n: index + 1 })}
                        />
                    </td>
                    <td>
                        <input
                            type="number"
                            min={CLOUD_OVERLAP_LIMITS.lv.min}
                            max={CLOUD_OVERLAP_LIMITS.lv.max}
                            step={CLOUD_OVERLAP_LIMITS.lv.step}
                            value={point.lvKm}
                            on:change={event =>
                                update(index, 'lvKm', valueOf(event))}
                            aria-label={t('垂直相关长度控制点 {n}', { n: index + 1 })}
                        />
                    </td>
                    <td>
                        <button
                            type="button"
                            class="remove"
                            on:click={() => remove(index)}
                            aria-label={t('删除云重叠控制点 {n}', { n: index + 1 })}
                        >×</button>
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
    <div class="actions">
        <button type="button" on:click={add}>{t('+ 控制点')}</button>
        <button type="button" on:click={reset}>{t('重置')}</button>
    </div>
</details>

<style lang="less">
    @import '../styles/mixins.less';
    .overlap-editor {
        margin: -2px 0 8px;
        color: inherit;
        font-size: @fs-body;
        opacity: 0.92;

        &.with-divider {
            margin-top: 0;
            padding-top: 7px;
            border-top: 1px solid @line-divider;
        }
    }

    summary {
        display: flex;
        align-items: baseline;
        gap: 8px;
        cursor: pointer;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.75;
    }

    .summary-hint {
        text-transform: none;
        letter-spacing: 0;
        font-size: @fs-body;
        opacity: 0.5;
    }

    .hint {
        margin: 6px 0 8px;
        line-height: 1.5;
        font-size: @fs-body;
        opacity: 0.6;
    }

    table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        margin: 8px 0 10px;
        table-layout: fixed;
    }

    th {
        padding: 0 6px 4px;
        text-align: center;
        font-weight: 500;
        font-size: @fs-xs;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: rgba(230, 233, 239, 0.48);
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }

    th:first-child {
        width: 28%;
    }

    th:nth-child(2) {
        width: 26%;
    }

    th:last-child {
        width: 30px;
    }

    td {
        padding: 3px 6px;
        text-align: center;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    }

    tbody tr:last-child td {
        border-bottom: 0;
    }

    tbody tr:hover td {
        background: rgba(255, 255, 255, 0.022);
    }

    input {
        display: block;
        width: 60px;
        height: 26px;
        margin: 0 auto;
        padding: 0 4px;
        box-sizing: border-box;
        color: #e6e9ef;
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: @r-sm;
        font: inherit;
        font-size: @fs-body;
        text-align: center;
        font-variant-numeric: tabular-nums;
        color-scheme: dark;
        appearance: textfield;

        &::-webkit-inner-spin-button,
        &::-webkit-outer-spin-button {
            margin: 0;
            appearance: none;
        }

        &:hover {
            border-color: rgba(255, 255, 255, 0.26);
        }

        &:focus {
            outline: none;
            border-color: rgba(255, 207, 135, 0.65);
        }
    }

    button {
        min-height: 25px;
        padding: 2px 8px;
        color: rgba(230, 233, 239, 0.62);
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: @r-sm;
        cursor: pointer;
        font: inherit;
        font-size: @fs-sm;

        &:hover {
            color: #e6e9ef;
            border-color: rgba(255, 255, 255, 0.3);
        }

        .ui-focus-ring(1px);
    }

    .remove {
        width: 24px;
        height: 24px;
        min-height: 0;
        padding: 0;
        line-height: 20px;
        color: rgba(230, 233, 239, 0.42);
        border-color: transparent;
        font-size: @fs-xl;

        &:hover {
            color: #ff8a8a;
            border-color: rgba(255, 138, 138, 0.35);
        }
    }

    .actions {
        display: flex;
        gap: 6px;
        margin-top: 2px;
    }
</style>
