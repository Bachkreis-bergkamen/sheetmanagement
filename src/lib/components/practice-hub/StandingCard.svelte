<script lang="ts">
	import { treeStage, type TreeStage } from '#lib/practice/tree.ts';
	import * as t from '#lib/i18n/texts.ts';
	import PracticeCat from '../PracticeCat.svelte';
	import PracticeTree from '../PracticeTree.svelte';
	import TodayGoal from './TodayGoal.svelte';

	/** How it's going, at a glance: the tree, today's minutes and the days in a row. The rest is in the folds further down. */
	let {
		minutes,
		streak,
		practising,
		treeTime,
		practisedToday
	}: {
		/** Practised today. */
		minutes: number;
		/** Days practised in a row. */
		streak: number;
		/** Whether practice time counts for the member's tree; null without an account. */
		practising: boolean | null;
		/** The tree's seconds so far. */
		treeTime: number;
		/** Practice time counted today, also from the parts; the cat is awake then. */
		practisedToday: boolean;
	} = $props();

	const tx = t.drills;

	/** The practice tree as it stands, growing as the member practises. */
	const tree = $derived(treeStage(treeTime));
	const nextTree = $derived(treeStage(tree.next));
	const treeName = (stage: TreeStage) => t.practiceTree.name(stage);
	const treeLeft = $derived(Math.max(0, tree.next - treeTime));
</script>

<section class="ui-card status" aria-label={tx.progress}>
	<div class="standing">
		{#if practising !== null}
			<!-- The practice tree, to the page with all of their practice time. -->
			<div class="tree-spot">
				<a class="tree-link" href="/ueben/zeit" aria-label={tx.treeLink}>
					<span class="tree-picture"><PracticeTree stage={tree} /></span>
				</a>
				<span class="cat"><PracticeCat awake={practisedToday || minutes > 0} /></span>
			</div>
		{/if}
		<div class="standing-text">
			{#if practising !== null}
				<span class="ui-label">{tx.treeTitle}</span>
				{#if practising}
					<strong class="tree-name">{treeName(tree)}</strong>
					<span class="tree-bar" role="progressbar" aria-label={tx.treeTitle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tree.progress * 100)}>
						<span style:width="{tree.progress * 100}%"></span>
					</span>
					<small>{t.practiceTree.next(t.practice.duration(treeLeft), treeName(nextTree))}</small>
					<a class="tree-on" href="/ueben/wald">{t.forest.title}</a>
				{:else}
					<strong class="tree-name">{tx.treeStart}</strong>
					{#if practising === false}<a class="tree-on" href="/ueben/zeit">{tx.treeOff}</a>{/if}
				{/if}
			{/if}
			<p class="today">
				<TodayGoal {minutes} />
				<span class="streak" title={tx.streakHint}>{tx.streak(streak)}</span>
			</p>
		</div>
	</div>
</section>

<style>
	.status {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
	}

	.standing {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.tree-link {
		flex: none;
		display: block;
		width: 96px;
		padding: var(--space-1);
		border-radius: var(--radius-m);
		background: var(--surface-2);
		transition: background-color 0.15s var(--ease);
	}

	.tree-link:hover {
		background: var(--accent-soft);
	}

	.tree-spot {
		position: relative;
		flex: none;
	}

	/* On the grass beside the trunk, a little over the edge. */
	.cat {
		position: absolute;
		right: -20px;
		bottom: -4px;
	}

	.tree-picture {
		display: block;
	}

	.standing-text {
		display: grid;
		flex: 1;
		gap: var(--space-1);
		min-width: 0;
	}

	.standing-text :global(.ui-label) {
		margin: 0;
	}

	.tree-name {
		font-size: var(--text-xl);
		line-height: 1.2;
	}

	.standing-text small {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.tree-on {
		color: var(--accent);
		font-size: var(--text-xs);
		text-decoration: underline;
	}

	.tree-bar {
		display: block;
		height: 6px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		overflow: hidden;
	}

	.tree-bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ok);
		transition: width 0.3s var(--ease);
	}

	.today {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-4);
		margin-top: var(--space-1);
		font-size: var(--text-sm);
	}

	.streak {
		color: var(--text-muted);
	}

	@media (max-width: 560px) {
		.status {
			padding: var(--space-4);
		}

		.tree-link {
			width: 84px;
		}
	}
</style>
