<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { RoundTally } from '#lib/practice/round/tally.svelte.ts';

	/** The end of a round: how many were right, how quick, what was new, and how much of the drill is known by now. */
	let { tally, mastered, items, onexit, onagain }: { tally: RoundTally; mastered: number; items: number; onexit: () => void; onagain: () => void } = $props();

	const tx = t.drills;
	const short = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value);
</script>

<div class="done">
	<p class="big">{tx.done}</p>
	<ul class="facts">
		{#if tally.rightAfterHearing}
			<li><strong>{tx.donePoints(short(tally.points), tally.answers.length)}</strong></li>
			<li>{tx.doneHeard(tally.rightAfterHearing)}</li>
		{:else}
			<li><strong>{tx.doneRight(tally.right, tally.answers.length)}</strong></li>
		{/if}
		{#if tally.typicalMs !== null}<li>{tx.doneTime(short(tally.typicalMs / 1000))}</li>{/if}
		{#if tally.introduced}<li>{tx.doneNew(tally.introduced)}</li>{/if}
		<li>{tx.mastered(mastered, items)}</li>
	</ul>
	<div class="row">
		<button type="button" class="btn ghost" onclick={onexit}>{tx.back}</button>
		<button type="button" class="btn" onclick={onagain}>{tx.again}</button>
	</div>
</div>

<style>
	.done {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		text-align: center;
	}

	.big {
		font-family: var(--font-display);
		font-size: var(--text-2xl);
	}

	.facts {
		display: grid;
		gap: var(--space-1);
		padding: 0;
		list-style: none;
		color: var(--text-muted);
	}

	.facts strong {
		color: var(--text);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}
</style>
