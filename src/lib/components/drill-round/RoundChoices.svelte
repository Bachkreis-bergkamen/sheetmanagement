<script lang="ts">
	import { choicesOf, type Choice, type Choosable } from '#lib/practice/round/choices.ts';
	import DrillStaff from '../DrillStaff.svelte';

	/** The answers to pick from: letters, keys, intervals, chords, written melodies or notes. Once answered, the right one and the one picked wrongly stand out. */
	let { question, chosen, answered, onchoose }: { question: Choosable; chosen: Choice | null; answered: boolean; onchoose: (choice: Choice) => void } = $props();

	const LAYOUT = { notes: 'letters', keys: 'options', ear: 'options', chord: 'options', dict: 'melodies', trans: 'chromatic' } as const;
	const choices = $derived(choicesOf(question));
	const layout = $derived(LAYOUT[question.kind]);
</script>

<div class={layout} role="group" aria-label={choices.label}>
	{#each choices.options as { value, label, melody }, i (value)}
		<button
			type="button"
			class="answer"
			class:wide={layout === 'options'}
			class:melody={!!melody}
			class:right={answered && choices.right === value}
			class:wrong={answered && chosen === value && choices.right !== value}
			disabled={answered}
			onclick={() => onchoose(value)}
		>
			<!-- The number answers it from the keyboard; letters have their own key. -->
			{#if layout === 'options' || melody}<kbd>{i + 1}</kbd>{/if}
			{#if melody && question.kind === 'dict'}<DrillStaff clef={question.clef} fifths={question.fifths} notes={melody} spacing={34} {label} />{:else}{label}{/if}
		</button>
	{/each}
</div>

<style>
	.letters {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: var(--space-2);
		max-width: 480px;
		width: 100%;
		margin-inline: auto;
	}

	.options {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
		max-width: 480px;
		width: 100%;
		margin-inline: auto;
	}

	.answer {
		min-height: 52px;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-xl);
		font-weight: 600;
		cursor: pointer;
		transition:
			background 0.15s,
			border-color 0.15s;
	}

	.answer.wide {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		font-size: var(--text-md);
	}

	.answer kbd {
		color: var(--text-muted);
		font-family: inherit;
		font-size: var(--text-2xs);
	}

	.answer:hover:not(:disabled) {
		border-color: var(--accent);
	}

	.answer:disabled {
		cursor: default;
		opacity: 0.6;
	}

	.answer.right {
		border: 2px solid var(--ok);
		background: color-mix(in oklab, var(--ok) 30%, var(--surface));
		color: var(--ok);
		opacity: 1;
	}

	.answer.wrong {
		border: 2px solid var(--danger);
		background: color-mix(in oklab, var(--danger) 25%, var(--surface));
		color: var(--danger);
		opacity: 1;
	}

	.chromatic {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: var(--space-2);
		max-width: 480px;
		width: 100%;
		margin-inline: auto;
	}

	.chromatic .answer {
		font-size: var(--text-md);
	}

	.melodies {
		display: grid;
		gap: var(--space-2);
		width: min(100%, 22rem);
		margin-inline: auto;
	}

	.answer.melody {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2);
		align-items: center;
		padding: 0 var(--space-3);
		font-size: var(--text-base);
	}

	/* Three staves to compare at a glance: small, a row each. */
	.answer.melody :global(.staff) {
		max-width: 12rem;
	}
</style>
