<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { MicProblem } from '#lib/practice/drills/sound.ts';
	import { midiOf } from '#lib/practice/drills/theory.ts';
	import type { Question } from '#lib/practice/drills/decks.ts';
	import { midiName } from '#lib/practice/round/feedback.ts';
	import MicDot from './MicDot.svelte';
	import MicProblemNote from './MicProblemNote.svelte';
	import TuneMeter from './TuneMeter.svelte';

	/** A note to play, or to tune into the chord held: turning the microphone on, and what it hears. */
	let {
		question,
		transposes,
		listening,
		answered,
		cents,
		problem,
		onstart
	}: {
		question: Extract<Question, { kind: 'play' | 'tune' }>;
		/** The instrument sounds other than written, so the sounding note is told too. */
		transposes: boolean;
		listening: boolean;
		answered: boolean;
		/** Tuning: the note's cents from pure as it's played. */
		cents: number | null;
		problem: MicProblem | null;
		onstart: () => void;
	} = $props();

	const tx = t.drills;
	const tune = $derived(question.kind === 'tune' ? question.tune : null);
	const [written, sounding] = $derived(question.kind === 'tune' ? [question.tune.target, question.tune.targetMidi] : [question.pitch, question.midi]);
</script>

<div class="play">
	{#if transposes}<p class="hint">{tx.sounding(midiName(midiOf(written)), midiName(sounding))}</p>{/if}
	{#if !listening}
		<button type="button" class="btn" onclick={onstart}><MicDot />{tune ? tx.tuneStart : tx.micStart}</button>
		{#if tune}<p class="hint">{tx.tuneHeadphones}</p>{/if}
	{:else if !answered}
		<p class="listening" role="status"><MicDot live />{tx.listening}</p>
	{/if}
	{#if tune && (listening || answered)}<TuneMeter pure={tune.pure} {cents} />{/if}
	{#if problem}<MicProblemNote {problem} />{/if}
</div>

<style>
	.play {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}

	.listening {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
