<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import type { Shown } from './types.ts';

	/** Under a question: `children` before the answer (skipping); after it what was said, hearing it again and going on. */
	let {
		feedback,
		replay,
		autoWait,
		waits,
		onreplay,
		onnext,
		children
	}: {
		feedback: Shown | null;
		/** The label for hearing it again. */
		replay: string;
		/** How long until the round goes on by itself, for the line under "Weiter"; null while it waits. */
		autoWait: number | null;
		/** Counts each wait, so the line starts again from full. */
		waits: number;
		onreplay: () => void;
		onnext: () => void;
		children: Snippet;
	} = $props();

	const tx = t.drills;
</script>

<div class="after" aria-live="polite">
	{#if feedback}
		<p class="feedback" class:ok={feedback.correct} class:gentle={feedback.gentle}>{feedback.text}</p>
		{#if feedback.tip}<p class="hint">{feedback.tip}</p>{/if}
	{/if}
	<div class="row">
		{#if feedback}
			<button type="button" class="btn ghost small" onclick={onreplay}>{replay}</button>
			<button type="button" class="btn go" onclick={onnext}>
				{tx.next}
				{#if autoWait !== null}
					{#key waits}<span class="drain" style:animation-duration="{autoWait}ms" aria-hidden="true"></span>{/key}
				{/if}
			</button>
		{:else}
			{@render children()}
		{/if}
	</div>
</div>

<style>
	/* "Weiter" with a line that runs out when the round goes on by itself. */
	.btn.go {
		position: relative;
		overflow: hidden;
	}

	.drain {
		position: absolute;
		inset: auto 0 0 0;
		height: 3px;
		background: currentColor;
		opacity: 0.5;
		transform-origin: left;
		animation: drain linear forwards;
	}

	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.drain {
			animation: none;
		}
	}

	.after {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		min-height: 92px;
		text-align: center;
	}

	.feedback {
		color: var(--danger);
		font-weight: 600;
	}

	/* Not yet, not wrong: a new note tried. */
	.feedback.gentle {
		color: var(--accent);
	}

	.feedback.ok {
		color: var(--ok);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
