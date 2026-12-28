<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { ScoreNames } from '#lib/practice/own-scores.ts';

	/** What one of the member's own scores is called: when it's added, and later to change it or delete it. */
	let {
		names,
		editing,
		onsave,
		oncancel,
		onremove
	}: { names: ScoreNames; editing: boolean; onsave: (names: ScoreNames) => Promise<void>; oncancel: () => void; onremove?: () => void } = $props();

	const tx = t.ownScores.form;
	let form = $state<HTMLFormElement>();
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let draft = $state({ ...names });

	// It opens above the list: brought into view, ready to type.
	$effect(() => {
		form?.scrollIntoView({ block: 'nearest' });
		form?.querySelector('input')?.focus({ preventScroll: true });
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		await onsave({ title: draft.title.trim(), composer: draft.composer.trim(), part: draft.part.trim() });
		busy = false;
	}
</script>

<form class="ui-card" bind:this={form} onsubmit={save} aria-labelledby="own-score">
	<h2 id="own-score">{editing ? tx.edit : tx.add}</h2>
	<label class="field">{tx.title}<input bind:value={draft.title} required maxlength="200" autocomplete="off" /></label>
	<div class="two">
		<label class="field">{tx.composer}<input bind:value={draft.composer} maxlength="120" autocomplete="off" /></label>
		<label class="field">{tx.part}<input bind:value={draft.part} maxlength="80" autocomplete="off" placeholder={tx.partHint} /></label>
	</div>
	<div class="actions">
		<button class="btn" disabled={busy || !draft.title.trim()}>{busy ? tx.saving : tx.save}</button>
		<button type="button" class="btn ghost" onclick={oncancel}>{tx.cancel}</button>
		{#if onremove}<button type="button" class="remove" onclick={onremove}>{tx.remove}</button>{/if}
	</div>
</form>

<style>
	form {
		display: grid;
		gap: var(--space-4);
		scroll-margin: calc(var(--header-height) + var(--space-4)) 0 var(--space-6);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: var(--space-3);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.remove {
		min-height: var(--tap);
		margin-left: auto;
		padding: 0;
		border: 0;
		background: none;
		color: var(--danger);
		font: inherit;
		font-size: var(--text-sm);
		font-weight: 600;
		cursor: pointer;
	}
</style>
