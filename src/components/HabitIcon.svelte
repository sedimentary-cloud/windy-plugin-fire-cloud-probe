<script lang="ts">
    export let broad: string = 'uncertain';
</script>

<svg
    class="habit-icon"
    viewBox="0 0 48 48"
    role="img"
    aria-label={`${broad} ice crystal`}
>
    {#if broad === 'liquid'}
        <path
            d="M24 5 C18 14 12 20 12 28 C12 35 17 41 24 41 C31 41 36 35 36 28 C36 20 30 14 24 5 Z"
            fill="#65bdf2"
        />
        <path d="M18 28 C19 33 22 36 26 38" fill="none" stroke="#d9f3ff" stroke-width="2" />
    {:else if broad === 'plate'}
        <polygon
            points="24,7 38,15 38,31 24,39 10,31 10,15"
            fill="#c6ddf2"
            stroke="#eef8ff"
            stroke-width="1.5"
        />
        <polygon
            points="24,12 33,17 33,28 24,33 15,28 15,17"
            fill="none"
            stroke="#7da8cc"
            stroke-width="1"
            opacity="0.7"
        />
    {:else if broad === 'column'}
        <polygon points="16,8 32,8 38,14 32,20 16,20 10,14" fill="#b7d4ee" />
        <polygon points="16,28 32,28 38,34 32,40 16,40 10,34" fill="#8fb8dc" />
        <path d="M16 8 L16 28 M32 8 L32 28 M38 14 L38 34 M10 14 L10 34" stroke="#dcefff" stroke-width="1.2" />
    {:else if broad === 'prism'}
        <polygon points="18,9 34,9 40,15 34,21 18,21 12,15" fill="#a9c7e4" />
        <polygon points="18,23 34,23 40,29 34,35 18,35 12,29" fill="#7fa8cd" />
        <path d="M18 9 L18 23 M34 9 L34 23 M40 15 L40 29 M12 15 L12 29" stroke="#e8f5ff" stroke-width="1.1" />
        <path d="M18 21 L18 23 M34 21 L34 23" stroke="#6f93b8" stroke-width="1" />
    {:else if broad === 'equant'}
        <circle cx="24" cy="24" r="16" fill="#b9c7d8" />
        <circle cx="19" cy="19" r="5" fill="#eef5ff" opacity="0.55" />
        <path d="M14 31 C19 36 29 36 34 31" fill="none" stroke="#7d8fa4" stroke-width="1.2" opacity="0.65" />
    {:else}
        <polygon
            points="24,8 38,16 38,32 24,40 10,32 10,16"
            fill="none"
            stroke="#8c96a4"
            stroke-width="1.5"
            stroke-dasharray="3 3"
        />
        <text x="24" y="29" text-anchor="middle" fill="#8c96a4" font-size="12">?</text>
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
