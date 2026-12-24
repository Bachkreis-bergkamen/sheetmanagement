<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import { optionLabel, type PollOption } from '#lib/polls/polls.ts';

	/** A poll option's calendar leaf: weekday, day and month; the text beside it says the same. */
	let { option, best = false }: { option: PollOption; best?: boolean } = $props();
	const when = $derived(optionLabel(option, config.locale));
</script>

<span class="date" class:best class:span={!!option.until} aria-hidden="true">
	<span class="weekday">{when.weekday}</span>
	<span class="day">{when.day}</span>
	<span class="month">{when.month}</span>
</span>

<style>
	.date {
		display: grid;
		place-items: center;
		flex: none;
		width: 54px;
		padding: var(--space-1) 0;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		line-height: 1.1;
	}

	.date.best {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.weekday,
	.month {
		font-size: var(--text-2xs);
		font-weight: 700;
		text-transform: uppercase;
	}

	.day {
		font-family: var(--font-display);
		font-size: var(--text-2xl);
		font-weight: 700;
	}

	/* "18–19" in the same block: a wider block, a little smaller. */
	.date.span {
		width: 72px;
	}

	.date.span .day {
		font-size: var(--text-xl);
	}
</style>
