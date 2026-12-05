<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { t } from '../lib/i18n';
    import {
        CLOUD_PHASE_LIMITS,
        DEFAULT_CLOUD_PHASE_POINTS,
        type CloudPhasePoint,
    } from '../lib/cloudOverlap';

    export let points: readonly CloudPhasePoint[] = DEFAULT_CLOUD_PHASE_POINTS;

    const dispatch = createEventDispatcher<{
        phasechange: CloudPhasePoint[];
    }>();

    const cloneDefaults = (): CloudPhasePoint[] =>
        DEFAULT_CLOUD_PHASE_POINTS.map(point => ({ ...point }));

    const valueOf = (event: Event): number =>
        Number((event.currentTarget as HTMLInputElement).valueAsNumber);

    const update = (
        index: number,
        field: keyof CloudPhasePoint,
        value: number,
    ) => {
        if (!Number.isFinite(value)) return;
        const next = points.map((point, i) =>
            i === index ? { ...point, [field]: value } : { ...point },
        );
        dispatch('phasechange', next);
    };

    const remove = (index: number) => {
        dispatch(
            'phasechange',
            points.filter((_, i) => i !== index).map(point => ({ ...point })),
        );
    };

    const add = () => {
        let tempC = -70;
        let extinctionPerKm = 0.1;
        if (points.length > 0) {
            const sorted = [...points].sort((a, b) => a.tempC - b.tempC);
            let bestGap = -1;
            for (let i = 0; i < sorted.length - 1; i++) {
                const gap = sorted[i + 1].tempC - sorted[i].tempC;
                if (gap > bestGap) {
                    bestGap = gap;
                    tempC = (sorted[i].tempC + sorted[i + 1].tempC) / 2;
                    extinctionPerKm =
                        (sorted[i].extinctionPerKm + sorted[i + 1].extinctionPerKm) / 2;
                }
            }
            if (bestGap <= 0) {
                tempC = -70;
                extinctionPerKm = 0.1;
            }
        }
        dispatch('phasechange', [
            ...points.map(point => ({ ...point })),
            {
                tempC: Math.round(tempC),
                extinctionPerKm: Number(extinctionPerKm.toFixed(3)),
            },
        ]);
    };

    const reset = () => dispatch('phasechange', cloneDefaults());
</script>

<details class="phase-editor">
    <summary>
        <span>{t('相态 κ(T)')}</span>
        <span class="summary-hint">{points.length} {t('个控制点')} · {t('冷卷云尾部')}</span>
    </summary>
    <p class="hint">
        {t('云内路径的有效消光系数，温度控制点之间线性插值。')}
        {t('低温低 κ 让深卷云在 100% 云量下仍然可见。')}
    </p>
    <table>
        <thead>
            <tr>
                <th>{t('温度 °C')}</th>
                <th>κ km⁻¹</th>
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
                            aria-label={t('相态温度控制点 {n}', { n: index + 1 })}
                        />
                    </td>
                    <td>
                        <input
                            type="number"
                            min={CLOUD_PHASE_LIMITS.extinctionPerKm.min}
                            max={CLOUD_PHASE_LIMITS.extinctionPerKm.max}
                            step="0.01"
                            value={point.extinctionPerKm}
                            on:change={event =>
                                update(index, 'extinctionPerKm', valueOf(event))}
                            aria-label={t('相态消光控制点 {n}', { n: index + 1 })}
                        />
                    </td>
                    <td>
                        <button
                            type="button"
                            class="remove"
                            on:click={() => remove(index)}
                            aria-label={t('删除相态控制点 {n}', { n: index + 1 })}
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

<style>
    .phase-editor {
        margin: -2px 0 8px;
        color: inherit;
        font-size: 12.5px;
        opacity: 0.82;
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
        font-size: 12px;
        opacity: 0.5;
    }

    .hint {
        margin: 6px 0 8px;
        line-height: 1.5;
        font-size: 12px;
        opacity: 0.6;
    }

    table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 8px;
    }

    th {
        padding: 3px 6px;
        text-align: left;
        font-weight: 500;
        font-size: 11px;
        opacity: 0.55;
    }

    td {
        padding: 3px 6px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    input {
        width: 72px;
        box-sizing: border-box;
        padding: 3px 5px;
        color: inherit;
        background: rgba(0, 0, 0, 0.25);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 3px;
        font: inherit;
    }

    button {
        padding: 3px 7px;
        color: inherit;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 3px;
        cursor: pointer;
        font: inherit;
    }

    button:hover {
        background: rgba(255, 255, 255, 0.16);
    }

    .remove {
        width: 24px;
        height: 24px;
        padding: 0;
        line-height: 20px;
        opacity: 0.6;
    }

    .actions {
        display: flex;
        gap: 8px;
    }
</style>
