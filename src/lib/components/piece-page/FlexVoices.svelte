<script lang="ts">
	import type { Snippet } from 'svelte';
	import { config } from '#lib/config/index.ts';
	import { scanWishHref } from '#lib/feedback/feedback.ts';
	import { flexKeys, flexRows } from '#lib/music/flex-rows.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { voiceName } from '#lib/music/my-parts.ts';
	import Segmented from '../Segmented.svelte';
	import type { Part } from './types.ts';

	/** A flexible arrangement's voices, 1 to 5 one below the other, in the key chosen above them. */
	let {
		parts,
		preset,
		row,
		wishFor
	}: {
		parts: Part[];
		/** The key of what the member plays. */
		preset: string | undefined;
		/** A part as the list around shows it. */
		row: Snippet<[Part]>;
		/** The piece's id for whoever may upload a voice or ask for a scan of it. */
		wishFor?: string;
	} = $props();

	const ALL = 'alle';
	const voice = voiceName(config);
	const keys = $derived(flexKeys(parts));
	const options = $derived([...keys.map((key) => ({ value: key, label: key })), { value: ALL, label: t.piece.flex.all }]);

	let chosen = $state<string | null>(null);
	const key = $derived(chosen && options.some((option) => option.value === chosen) ? chosen : preset && keys.includes(preset) ? preset : ALL);
	const rows = $derived(flexRows(parts, key === ALL ? undefined : key));
</script>

{#if keys.length > 1}
	<div class="keys">
		<span>{t.piece.flex.key}</span>
		<Segmented {options} bind:value={() => key, (value) => (chosen = value)} label={t.piece.flex.key} />
	</div>
{/if}
<ul class="voices">
	{#each rows as { number, parts, elsewhere } (number)}
		{#each parts as part (part.id)}
			{@render row(part)}
		{:else}
			<li class="none">
				<span class="name">{t.piece.flex.voice(number)}</span>
				<span>{t.piece.flex.elsewhere(key, elsewhere)}</span>
				{#if wishFor && voice}<a href={scanWishHref(wishFor, { instrument: voice, number, key })} aria-label={t.piece.flex.wish(number, key)}>{t.offers.link}</a>{/if}
			</li>
		{/each}
	{/each}
</ul>

<style>
	.keys {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-1) var(--space-4) var(--space-3);
		border-bottom: 1px solid var(--hairline);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.voices {
		margin: 0 0 -1px;
		padding: 0;
		list-style: none;
	}

	/* Not there in this key: as tall as a part, but quiet and nothing to tap. */
	.none {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-3);
		min-height: 54px;
		padding: var(--space-2) var(--space-4) var(--space-2) calc(var(--space-4) + 32px + var(--space-3));
		border-bottom: 1px solid var(--hairline);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.none a {
		padding: var(--space-2) 0;
		color: var(--accent);
		font-weight: 600;
	}

	.name {
		font-size: var(--text-md);
		font-weight: 600;
	}
</style>
