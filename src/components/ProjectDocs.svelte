<script lang="ts">
    import { language } from '../lib/i18n';
    import ProjectDocsEn from './ProjectDocsEn.svelte';
    import ProjectDocsZh from './ProjectDocsZh.svelte';
</script>

{#if $language === 'en'}
    <ProjectDocsEn />
{:else}
    <ProjectDocsZh />
{/if}
