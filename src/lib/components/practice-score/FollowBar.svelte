<script lang="ts">
	import { showError, showToast } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import Icon from '../Icon.svelte';

	/**
	 * Tapping a part's lines to a recording (PracticeScore), above the page: what to do, the next
	 * line without aiming at it, one line back, and the end.
	 */
	let {
		follower,
		canNext,
		onnext
	}: {
		follower: ScoreFollower;
		/** The line after the last one was found on a page. */
		canNext: boolean;
		onnext: () => void;
	} = $props();
	const texts = t.practice.follow;
	const count = $derived(follower.taps?.length ?? 0);

	async function finish() {
		const saved = await follower.finish();
		if (saved === 'saved') showToast(texts.saved);
		else if (saved === 'failed') showError(texts.failed);
	}
	function cancel() {
		if (!count || confirm(texts.confirmCancel)) follower.cancel();
	}
</script>

<div class="bar follow" role="region" aria-label={texts.title}>
	<p>{texts.how} <span class="count" role="status">{texts.count(count)}</span></p>
	<div class="group">
		<button type="button" class="tool text next" disabled={!canNext} onpointerdown={() => follower.press()} onclick={onnext}><Icon name="down" size={15} />{texts.next}</button>
		<button type="button" class="tool text" disabled={!count || follower.saving} onclick={() => follower.undo()}>{texts.undo}</button>
		<button type="button" class="tool text" disabled={!count || follower.saving} onpointerdown={() => follower.press()} onclick={finish}><Icon name="check" size={15} />{texts.finish}</button>
		<button type="button" class="tool text" disabled={follower.saving} onclick={cancel}>{texts.cancel}</button>
	</div>
</div>

<style>
	.follow {
		padding: var(--space-2);
		border: 1px solid var(--accent);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	p {
		margin: 0;
		font-size: var(--text-sm);
	}

	.count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.next:not(:disabled) {
		background: var(--accent);
		color: var(--accent-contrast);
	}
</style>
