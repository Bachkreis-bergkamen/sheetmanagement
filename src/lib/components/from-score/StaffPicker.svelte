<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { FoundPage } from '#lib/music/part-paper.ts';
	import type { Choice, Pick } from '#lib/music/staff-choice.ts';
	import Icon from '../Icon.svelte';

	/** A page of the score with its staves to tap on: the chosen one of each system stands out. */
	interface Props {
		page: FoundPage;
		/** The number of its first system in the whole score, from 0. */
		first: number;
		choices: Choice[];
		onpick: (system: number, staff: Pick) => void;
	}
	let { page, first, choices, onpick }: Props = $props();
	const tx = t.fromScore;

	let url = $state('');
	$effect(() => {
		const made = URL.createObjectURL(page.picture);
		url = made;
		return () => URL.revokeObjectURL(made);
	});

	const share = (part: number, whole: number) => `${((100 * part) / whole).toFixed(2)}%`;
	/** Each staff's place on the page, reaching halfway to its neighbours. */
	const systems = $derived(
		page.systems.map((system) =>
			system.map((staff, i) => {
				const top = Math.min(...staff.tops);
				const bottom = Math.max(...staff.bottoms);
				const above = system[i - 1] ? (Math.max(...system[i - 1].bottoms) + top) / 2 : top - staff.gap * 3;
				const below = system[i + 1] ? (Math.min(...system[i + 1].tops) + bottom) / 2 : bottom + staff.gap * 3;
				return { top: share(above, page.height), height: share(below - above, page.height), at: share(above, page.height) };
			})
		)
	);
</script>

<figure>
	<figcaption class="ui-hint">{tx.page(page.number)}</figcaption>
	<div class="page">
		{#if url}<img src={url} alt="" width={page.width} height={page.height} />{/if}
		{#each systems as staves, i (i)}
			{@const n = first + i}
			{@const choice = choices[n]}
			{#each staves as { top, height }, staff (staff)}
				<button
					type="button"
					class="staff"
					class:chosen={choice?.staff === staff}
					class:unsure={choice?.staff === staff && !choice.sure}
					style:top
					style:height
					aria-pressed={choice?.staff === staff}
					aria-label={tx.staff(n + 1, staff + 1)}
					onclick={() => onpick(n, staff)}
				></button>
			{/each}
			{#if choice?.staff !== undefined}
				<div class="tools" id="system-{n}" style:top={staves[0].at}>
					{#if !choice.sure}<button type="button" class="tool yes" aria-label="{tx.system(n + 1)}: {tx.fits}" onclick={() => onpick(n, choice.staff!)}><Icon name="check" size={14} />{tx.fits}</button>{/if}
					<button type="button" class="tool" class:on={choice.staff === null} aria-pressed={choice.staff === null} aria-label="{tx.system(n + 1)}: {tx.pauses}" onclick={() => onpick(n, null)}>{tx.pauses}</button>
				</div>
			{/if}
		{/each}
	</div>
</figure>

<style>
	figure {
		margin: 0;
	}

	.page {
		position: relative;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--radius-s);
		background: white;
	}

	img {
		display: block;
		width: 100%;
		height: auto;
	}

	.staff {
		position: absolute;
		left: 0;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	.staff:hover {
		background: color-mix(in oklab, var(--accent) 12%, transparent);
	}

	.staff:focus-visible {
		outline: 3px solid var(--accent);
		outline-offset: -3px;
	}

	.staff.chosen {
		background: color-mix(in oklab, var(--ok) 26%, transparent);
	}

	.staff.unsure {
		background: color-mix(in oklab, var(--warn) 34%, transparent);
	}

	.tools {
		position: absolute;
		right: var(--space-1);
		display: flex;
		gap: var(--space-1);
		scroll-margin-top: calc(var(--header-height) + var(--space-7));
	}

	.tool {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 28px;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-pill);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--text-2xs);
		font-weight: 600;
		cursor: pointer;
	}

	.tool.on,
	.tool.yes {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-contrast);
	}
</style>
