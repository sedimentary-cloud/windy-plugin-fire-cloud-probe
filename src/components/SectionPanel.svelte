<script lang="ts">
    export let title = '';
    export let subtitle = '';
    export let variant: 'panel' | 'content' = 'panel';
    export let prominent = false;
    export let stretch = false;
</script>

<section
    class="section section--{variant}"
    class:section--prominent={prominent}
    class:section--stretch={stretch}
    aria-label={title}
>
    {#if title || subtitle}
        <header class="section-head">
            {#if title}<h3>{title}</h3>{/if}
            {#if subtitle}<span class="section-subtitle">{subtitle}</span>{/if}
            <slot name="actions" />
        </header>
    {/if}
    <div class="section-body">
        <slot />
    </div>
</section>

<style lang="less">
    @import '../styles/tokens.less';
    .section {
        min-width: 0;
        margin-bottom: 8px;
    }

    .section--panel {
        padding: 8px 10px 10px;
        border: 1px solid @line-panel;
        border-radius: @r-lg;
        background: rgba(255, 255, 255, 0.022);
    }

    .section--content {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid @line-panel;
    }

    .section-head {
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 7px;
    }

    h3 {
        margin: 0;
        color: rgba(230, 233, 239, 0.5);
        font-size: @fs-body;
        font-weight: 600;
        letter-spacing: 0.09em;
        text-transform: uppercase;
    }

    .section--prominent h3 {
        color: rgba(230, 233, 239, 0.72);
        font-size: @fs-title;
        font-weight: 700;
        letter-spacing: 0.05em;
    }

    .section-subtitle {
        color: rgba(230, 233, 239, 0.32);
        font-size: @fs-xs;
        letter-spacing: 0.03em;
    }

    .section--stretch {
        height: 100%;
        margin-bottom: 0;
    }

    .section-body {
        min-width: 0;
    }
</style>
