<script lang="ts">
	import TextSize from '#lib/components/TextSize.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import * as t from '#lib/i18n/texts.ts';
</script>

<!-- How the app looks on this device. -->
<div class="ui-list" data-tour="view">
	<div class="choice"><span>{t.theme.label}</span><ThemeToggle /></div>
	<div class="choice"><span>{t.textSize.label}</span><TextSize /></div>
</div>

<style>
	.choice {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		min-height: 60px;
		padding: var(--space-3) var(--space-4);
	}

	.choice + .choice {
		border-top: 1px solid var(--hairline);
	}
</style>
