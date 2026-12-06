<script lang="ts">
    import { t } from '../lib/i18n';
</script>

<div class="loading-mask" role="status" aria-live="polite">
    <span class="loading-spinner" aria-hidden="true"></span>
    <b>{t('加载中…')}</b>
</div>

<style lang="less">
    @import '../styles/tokens.less';
    .loading-mask {
        position: absolute;
        inset: 0;
        z-index: 4;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border-radius: @r-panel;
        background: rgba(20, 24, 30, 0.55);
        backdrop-filter: blur(1px);
        -webkit-backdrop-filter: blur(1px);
        color: rgba(230, 233, 239, 0.78);
        font-size: @fs-lg;
        letter-spacing: 0.02em;
        pointer-events: auto;
    }

    .loading-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.2);
        border-top-color: @accent;
        border-radius: 50%;
        animation: loading-spin 0.8s linear infinite;
    }

    @keyframes loading-spin {
        to {
            transform: rotate(360deg);
        }
    }
</style>
