<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import {
        CLOUD_OVERLAP_LIMITS,
        CLOUD_PHASE_LIMITS,
        DEFAULT_CLOUD_OVERLAP_POINTS,
        type CloudOverlapPoint,
    } from '../lib/cloudOverlap';

    export let points: readonly CloudOverlapPoint[] = DEFAULT_CLOUD_OVERLAP_POINTS;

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

<details class="overlap-editor">
    <summary>
        <span>cloud overlap L(T)</span>
        <span class="summary-hint">{points.length} points · Lh / Lv</span>
    </summary>
    <p class="hint">
        Decorrelation lengths in km, linearly interpolated in local temperature.
        Defaults: Lh 80→10 km from cold to warm, Lv = 2 km; edit a row to change it.
    </p>
    <table>
        <thead>
            <tr>
                <th>T °C</th>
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
                            aria-label={`overlap temperature point ${index + 1}`}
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
                            aria-label={`horizontal overlap length point ${index + 1}`}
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
                            aria-label={`vertical overlap length point ${index + 1}`}
                        />
                    </td>
                    <td>
                        <button
                            type="button"
                            class="remove"
                            on:click={() => remove(index)}
                            aria-label={`remove overlap point ${index + 1}`}
                        >×</button>
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
    <div class="actions">
        <button type="button" on:click={add}>+ point</button>
        <button type="button" on:click={reset}>reset</button>
    </div>
</details>

<style>
    .overlap-editor {
        margin: -2px 0 8px;
        color: inherit;
        font-size: 13px;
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
        padding: 3px 4px;
        text-align: left;
        font-weight: 500;
        font-size: 11px;
        opacity: 0.55;
    }

    td {
        padding: 3px 4px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    input {
        width: 58px;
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
