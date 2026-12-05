<script lang="ts">
    export let title = '';
    export let subtitle = '';
    export let variant: 'panel' | 'content' = 'panel';
    export let prominent = false;
</script>

<section class="section section--{variant}" class:section--prominent={prominent} aria-label={title}>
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
    .section {
        min-width: 0;
        margin-bottom: 8px;
    }

    .section--panel {
        padding: 8px 10px 10px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.022);
    }

    .section--content {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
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
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.09em;
        text-transform: uppercase;
    }

    .section--content:not(.section--prominent) h3 {
        color: rgba(230, 233, 239, 0.62);
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.06em;
    }

    .section--prominent h3 {
        color: rgba(230, 233, 239, 0.72);
        font-size: 15px;
        font-weight: 700;
        letter-spacing: 0.05em;
    }

    .section-subtitle {
        color: rgba(230, 233, 239, 0.32);
        font-size: 9.5px;
        letter-spacing: 0.03em;
    }

    .section-body {
        min-width: 0;
    }
</style>
