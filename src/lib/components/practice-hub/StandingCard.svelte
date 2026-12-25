<script lang="ts">
	import { DAILY_GOAL_MINUTES, history, type DrillData } from '#lib/practice/drills/progress.ts';
	import { PROFILE_IDS, type InstrumentProfile, type ProfileId } from '#lib/practice/drills/instruments.ts';
	import { UNLOCK_AT, type ClefStep } from '#lib/practice/drills/levels.ts';
	import type { CardState, DrillCard } from '#lib/practice/drills/progression.ts';
	import { canGrow } from '#lib/practice/drills/reach.ts';
	import { CLEFS, type Clef } from '#lib/practice/drills/theory.ts';
	import { currentStage, type Stage } from '#lib/practice/hub/hub.ts';
	import { treeStage, type TreeStage } from '#lib/practice/tree.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import PracticeHistory from '../PracticeHistory.svelte';
	import PracticeCat from '../PracticeCat.svelte';
	import PracticeTree from '../PracticeTree.svelte';
	import TodayGoal from './TodayGoal.svelte';

	/** One card for where the member stands: the tree and today, the stages, the instrument with its clefs and range. */
	let {
		days,
		minutes,
		streak,
		practising,
		treeTime,
		practisedToday,
		stages: stageList,
		cards,
		instrument,
		prof,
		clefs,
		chosenClef,
		ladder,
		sound,
		reach,
		changing = $bindable(),
		onsetting,
		onreach
	}: {
		/** What was practised, by day. */
		days: DrillData['days'];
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
		stages: Stage[];
		cards: Record<DrillCard, CardState>;
		instrument: ProfileId;
		prof: InstrumentProfile;
		clefs: Clef[];
		/** One clef chosen by hand; null: all the instrument's open ones. */
		chosenClef: Clef | null;
		ladder: ClefStep[];
		sound: boolean;
		/** The player's range in words; `measured` once they took the test. */
		reach: { low: string; high: string; measured: boolean };
		/** The fields for instrument and clef are open. */
		changing: boolean;
		onsetting: (change: Partial<DrillData['settings']>) => void;
		/** Starts the range test. */
		onreach: () => void;
	} = $props();

	const tx = t.drills;
	/** The last two weeks, for the member's own view of how it's going. */
	const lastDays = $derived(history(days));
	/** The stage the member is working in: the last one with a drill open. */
	const current = $derived(currentStage(stageList));

	/** The practice tree as it stands, growing as the member practises. */
	const tree = $derived(treeStage(treeTime));
	const nextTree = $derived(treeStage(tree.next));
	const treeName = (stage: TreeStage) => t.practiceTree.name(stage);
	const treeLeft = $derived(Math.max(0, tree.next - treeTime));

	/** The clefs still to come; none to show with a single clef, or both at once (piano). */
	const steps = $derived(prof.clefs.length > 1 && !prof.together ? ladder : []);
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
	{#if lastDays.some((day) => day.answers > 0)}<PracticeHistory days={lastDays} goal={DAILY_GOAL_MINUTES} />{/if}

	<ol class="strip" aria-label={tx.stagesLabel}>
		{#each stageList as stage (stage.number)}
			<li class:done={stage.open === stage.shown.length} class:here={stage.number === current}>
				<a href="#stage-{stage.number}" aria-current={stage.number === current ? 'step' : undefined}>
					<span class="pips" aria-hidden="true">
						{#each stage.shown as { kind } (kind)}<span class:open={cards[kind as DrillCard].open}></span>{/each}
					</span>
					<span class="strip-name"><span class="strip-number">{stage.number + 1}</span> {tx.stages[stage.number]}</span>
					<span class="sr-only">{tx.stageOpen(stage.open, stage.shown.length)}</span>
				</a>
			</li>
		{/each}
	</ol>

	<div class="setup">
		<div class="current">
			<p class="playing">
				<Icon name="music" size={18} />
				<strong>{tx.instruments[instrument]}</strong>
				<span class="ui-muted">· {clefs.map((clef) => tx.clefs[clef]).join(', ')}{chosenClef ? '' : ` (${tx.auto})`}</span>
				<button type="button" class="link" aria-expanded={changing} onclick={() => (changing = !changing)}>{tx.change}</button>
			</p>
			{#if changing}
				<div class="fields">
					<label class="field">
						{tx.instrument}
						<select
							value={instrument}
							onchange={(event) => onsetting({ instrument: event.currentTarget.value as ProfileId, clef: undefined, announced: event.currentTarget.value })}
						>
							{#each PROFILE_IDS as id (id)}<option value={id}>{tx.instruments[id]}</option>{/each}
						</select>
					</label>
					<label class="field">
						{tx.clef}
						<select value={chosenClef ?? ''} onchange={(event) => onsetting({ clef: (event.currentTarget.value || undefined) as Clef | undefined })}>
							<option value="">{tx.clefAuto(clefs.map((clef) => tx.clefs[clef]).join(', '))}</option>
							{#each CLEFS as each (each)}<option value={each}>{tx.clefs[each]}</option>{/each}
						</select>
					</label>
					<label class="check">
						<input type="checkbox" checked={sound} onchange={(event) => onsetting({ sound: event.currentTarget.checked })} />
						{tx.sound}
					</label>
				</div>
				<p class="hint">{tx.changeHint(prof.clefs.length > 1)}</p>
			{/if}
			{#if canGrow(instrument)}
				
				<p class="playing">
					<span class="ui-muted">{tx.reach.label(reach.low, reach.high)}</span>
					<button type="button" class="link" onclick={onreach}>{reach.measured ? tx.reach.again : tx.reach.title}</button>
				</p>
			{/if}
		</div>
	</div>
	{#if steps.length && !chosenClef}
		<ol class="ladder" aria-label={tx.ladder}>
			{#each steps as step, i (step.clef)}
				<li class:open={step.open}>
					<Icon name={step.open ? 'check' : 'clock'} size={16} />
					{#if step.open}
						<span>{tx.clefs[step.clef]}</span>
					{:else}
						<span>{tx.clefLocked(tx.clefs[step.clef], tx.clefs[steps[i - 1].clef], Math.min(steps[i - 1].mastered, UNLOCK_AT), UNLOCK_AT)}</span>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	/* One card for where the member stands: the tree and today, the stages, the instrument. */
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

	/* The stages as a strip: a pip per drill, filled once it's open. */
	.strip {
		display: grid;
		grid-auto-columns: 1fr;
		grid-auto-flow: column;
		gap: var(--space-2);
		padding: var(--space-4) 0 0;
		border-top: 1px solid var(--hairline);
		list-style: none;
	}

	.strip a {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		height: 100%;
		min-height: var(--tap, 44px);
		padding: var(--space-2);
		border-radius: var(--radius-control);
		color: var(--text-muted);
		text-decoration: none;
		transition: background-color 0.15s var(--ease);
	}

	.strip a:hover {
		background: var(--surface-2);
	}

	.strip .here a {
		background: var(--accent-soft);
		color: var(--text);
	}

	.pips {
		display: flex;
		gap: 3px;
	}

	.pips span {
		flex: 1;
		height: 6px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	.pips span.open {
		background: var(--accent);
		box-shadow: none;
	}

	.strip .done .pips span.open {
		background: var(--ok);
	}

	.strip-name {
		font-size: var(--text-xs);
		font-weight: 600;
		line-height: 1.25;
	}

	.strip-number {
		font-variant-numeric: tabular-nums;
	}

	.setup {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px solid var(--hairline);
	}

	.current {
		display: grid;
		gap: var(--space-3);
	}

	.playing {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-md);
	}

	.link {
		min-height: 32px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.fields {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3) var(--space-4);
	}

	.setup select {
		min-width: 12rem;
	}

	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		font-size: var(--text-sm);
	}

	.ladder {
		display: grid;
		gap: var(--space-1);
		list-style: none;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.ladder li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.ladder li.open {
		color: var(--ok);
		font-weight: 600;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	@media (max-width: 560px) {
		.status {
			padding: var(--space-4);
		}

		.tree-link {
			width: 84px;
		}

		.strip {
			gap: var(--space-1);
		}

		.strip a {
			padding: var(--space-2) var(--space-1);
		}
	}
</style>
