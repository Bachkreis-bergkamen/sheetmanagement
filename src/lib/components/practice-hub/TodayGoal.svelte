<script lang="ts">
	import { DAILY_GOAL_MINUTES } from '#lib/practice/drills/progress.ts';
	import * as t from '#lib/i18n/texts.ts';

	/** Today's minutes against the daily goal, as a ring that fills. */
	let { minutes }: { minutes: number } = $props();
</script>

<span class="goal">
	<span class="ring" style:--done="{Math.min(1, minutes / DAILY_GOAL_MINUTES) * 100}%" aria-hidden="true"></span>
	{t.drills.today(minutes, DAILY_GOAL_MINUTES)}
</span>

<style>
	.goal {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.ring {
		flex: none;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: conic-gradient(var(--accent) var(--done), var(--surface-2) 0);
		mask: radial-gradient(circle, transparent 5px, #000 6px);
	}
</style>
