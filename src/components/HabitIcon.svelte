<script lang="ts">
    export let broad: string = 'liquid';

    const HABIT_LABELS: Record<string, string> = {
        plate: '片状',
        column: '柱状',
        prism: '棱柱',
        equant: '等轴',
        liquid: '液态',
        uncertain: '不确定',
    };

    const hexPoints = (cx: number, cy: number, rx: number, ry: number): string =>
        [
            [cx, cy - ry],
            [cx + rx, cy - ry / 2],
            [cx + rx, cy + ry / 2],
            [cx, cy + ry],
            [cx - rx, cy + ry / 2],
            [cx - rx, cy - ry / 2],
        ]
            .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
            .join(' ');

    $: prism =
        broad === 'plate'
            ? { rx: 15, ry: 5.5, topY: 19, h: 5 }
            : broad === 'column'
              ? { rx: 7, ry: 3, topY: 7, h: 31 }
              : broad === 'prism'
                ? { rx: 10.5, ry: 4.2, topY: 12, h: 18 }
                : null;
    $: prismTop = prism ? hexPoints(24, prism.topY, prism.rx, prism.ry) : '';
    $: prismBottomY = prism ? prism.topY + prism.h : 0;
    $: prismBottom = prism
        ? hexPoints(24, prismBottomY, prism.rx, prism.ry)
        : '';
    $: prismBody = prism
        ? [
              [24 - prism.rx, prism.topY + prism.ry / 2],
              [24 + prism.rx, prism.topY + prism.ry / 2],
              [24 + prism.rx, prismBottomY + prism.ry / 2],
              [24, prismBottomY + prism.ry],
              [24 - prism.rx, prismBottomY + prism.ry / 2],
          ]
              .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
              .join(' ')
        : '';
</script>

<svg
    class="habit-icon"
    viewBox="0 0 48 48"
    role="img"
    aria-label={`${HABIT_LABELS[broad] ?? broad} 冰晶`}
>
    {#if broad === 'liquid'}
        <circle cx="24" cy="24" r="16" fill="#65bdf2" />
        <circle cx="19" cy="18" r="5" fill="#eefaff" opacity="0.55" />
    {:else if prism}
        <!-- Different aspect ratios of the same hexagonal prism. -->
        <polygon points={prismBody} fill="#7fa8cd" />
        <polygon points={prismBottom} fill="#6b95bb" />
        <polygon points={prismTop} fill="#c6ddf2" />
        <path
            d={`M${24 - prism.rx},${prism.topY + prism.ry / 2} L${24 - prism.rx},${prismBottomY + prism.ry / 2} M${24 + prism.rx},${prism.topY + prism.ry / 2} L${24 + prism.rx},${prismBottomY + prism.ry / 2}`}
            stroke="#e8f5ff"
            stroke-width="1.1"
            fill="none"
        />
    {:else if broad === 'equant'}
        <!-- Hexagonal prism capped by pyramidal {1,0,-1,1}-like faces. -->
        <polygon points="24,3 34,14 14,14" fill="#b7c9db" />
        <polygon points="24,3 14,14 24,18" fill="#94aec8" />
        <polygon points="24,3 34,14 24,18" fill="#d4e2f0" />
        <polygon points="14,14 34,14 34,31 24,35 14,31" fill="#8fa8c1" />
        <polygon points="14,31 24,35 24,45" fill="#728ba4" />
        <polygon points="34,31 24,35 24,45" fill="#a9bfd4" />
        <polygon points="14,14 34,14 34,31 24,35 14,31" fill="none" stroke="#e3f1ff" stroke-width="1" />
        <path d="M14 14 L14 31 M34 14 L34 31" stroke="#e3f1ff" stroke-width="1" opacity="0.75" />
    {/if}
</svg>

<style>
    .habit-icon {
        width: 30px;
        height: 30px;
        display: block;
        flex: 0 0 30px;
    }
</style>
