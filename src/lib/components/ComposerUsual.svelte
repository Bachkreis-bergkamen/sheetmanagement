<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { joinList, splitList } from '#lib/repertoire/lists.ts';

	/**
	 * Under a composer field (#638): offers the archive's one spelling for what was typed. Inside a
	 * label, the field needs its own aria-label, or this becomes part of its name.
	 */
	let { value, use }: { value: string | undefined; use: (name: string) => void } = $props();

	const names = $derived(splitList(value));
	// The known names are only loaded once something is typed: this sits on pages every member opens.
	const known = $derived(names.length ? import('#lib/music/composer-names.ts') : null);
</script>

{#await known then module}
	{@const usual = joinList(names.map((name) => module?.fullComposer(name) ?? name))}
	{#if usual !== joinList(names)}
		<span class="usual">
			{t.composerTidy.usual(usual)}
			<button class="btn ghost small" type="button" onclick={() => use(usual)}>{t.composerTidy.useUsual}</button>
		</span>
	{/if}
{/await}

<style>
	.usual {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}
</style>
