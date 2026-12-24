<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { DailyStep } from '#lib/practice/hub/hub.ts';
	import Icon from '../Icon.svelte';
	import TodayGoal from './TodayGoal.svelte';

	/** The daily round as the way in: what's in it today, a big start, and what comes after. */
	let {
		steps,
		minutes,
		done,
		program,
		onstart
	}: {
		/** What today's round would go through. */
		steps: Exclude<DailyStep, 'done'>[];
		/** Practised today. */
		minutes: number;
		/** A round was finished on this visit: the card then offers another. */
		done: boolean;
		/** The next concert's parts to go on with. */
		program: { title: string; url: string } | null | undefined;
		onstart: () => void;
	} = $props();

	const tx = t.drills;
</script>

<section class="ui-card daily-hero" aria-labelledby="daily-title">
	<div class="daily-text">
		<span class="ui-label">{tx.daily.hero}</span>
		<h2 id="daily-title"><Icon name="sparkle" size={20} />{tx.kinds.mix.title}</h2>
		<p class="lead">{tx.kinds.mix.lead}</p>
		<p class="daily-plan">{tx.daily.plan(steps.map((step) => tx.daily.steps[step]).join(' · '))}</p>
	</div>
	<div class="daily-go">
		<TodayGoal {minutes} />
		{#if done}<p class="hint">{tx.daily.again}</p>{/if}
		<button type="button" class="btn big-start" onclick={onstart}>
			<Icon name="arrow" size={18} />{done ? tx.again : tx.daily.start}
		</button>
		{#if program}
			<a class="daily-after" href={program.url}>
				<span class="ui-label">{tx.daily.after}</span>
				<span>{tx.daily.afterProgram(program.title)}<Icon name="chevron" size={14} /></span>
			</a>
		{/if}
	</div>
</section>

<style>
	/* The daily round as the way in: text on the left, the start on the right; stacked on a phone. */
	.daily-hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-4) var(--space-6, 2rem);
		padding: var(--space-5);
		border-color: color-mix(in oklab, var(--accent) 40%, var(--hairline));
		background: linear-gradient(135deg, var(--accent-soft), var(--surface) 70%);
	}

	.daily-text {
		display: grid;
		gap: var(--space-1);
	}

	.daily-hero h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--text-2xl);
	}

	.daily-hero h2 :global(svg) {
		color: var(--accent);
	}

	.daily-hero .lead,
	.daily-plan {
		margin: 0;
	}

	.daily-plan {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.daily-go {
		display: grid;
		justify-items: stretch;
		gap: var(--space-2);
		min-width: 15rem;
	}

	.daily-go > :global(.goal),
	.daily-go .hint {
		justify-self: center;
		margin: 0;
		font-size: var(--text-sm);
	}

	.big-start {
		justify-content: center;
		min-height: 52px;
		font-size: var(--text-lg);
	}

	.daily-after {
		display: grid;
		gap: 2px;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		text-decoration: none;
	}

	.daily-after > span:last-child {
		display: inline-flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		font-weight: 600;
	}

	.daily-after:hover {
		border-color: var(--accent);
	}

	.lead,
	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	@media (max-width: 640px) {
		.daily-hero {
			grid-template-columns: minmax(0, 1fr);
			padding: var(--space-4);
		}

		.daily-go {
			min-width: 0;
		}
	}
</style>
