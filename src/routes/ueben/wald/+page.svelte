<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PracticeCat from '#lib/components/PracticeCat.svelte';
	import PracticeTree from '#lib/components/PracticeTree.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { stageOf } from '#lib/practice/forest.ts';

	let { data, form } = $props();
	const tx = t.forest;
	const saving = new FormState();
	const page = $derived(data.page);
	const forest = $derived(page?.forest ?? null);
	const goal = $derived(forest?.goal ?? null);
	const share = $derived(goal ? Math.min(100, Math.round((goal.done / goal.hours) * 100)) : 0);
	const count = $derived(forest ? forest.trees.length + forest.more : 0);
</script>

<Title title={tx.title} />
<a class="back" href="/ueben/zeit"><Icon name="back" size={18} />{t.practice.title}</a>
<PageHeader title={tx.title} lead={tx.lead} />

{#if !page}
	<p class="msg error" role="alert">{tx.unavailable}</p>
{:else}
	<div class="wrap">
		{#if form && 'message' in form && form.message}<p class="msg error" role="alert">{form.message}</p>{/if}

		{#if forest && goal && page.concert}
			<section class="ui-card goal" aria-labelledby="goal">
				<h2 id="goal">{tx.goalTitle(page.concert.title)}</h2>
				<p class="hours"><strong>{tx.done(goal.done, goal.hours)}</strong> <span class="ui-hint">{tx.goalDay(formatDay(page.concert.day, config.locale))}</span></p>
				<div class="bar" role="progressbar" aria-labelledby="goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><span style:width="{share}%"></span></div>
				<p class="ui-hint">{goal.done >= goal.hours ? tx.reached : tx.goalHint}</p>
			</section>
		{/if}

		<section class="ui-card meadow" class:empty={!forest} aria-label={tx.title}>
			{#if forest}
				<div class="trees" role="img" aria-label={tx.picture(count)}>
					{#each forest.trees as tree, i (i)}
						<span class="tree" class:mine={tree.mine}>
							<PracticeTree stage={stageOf(tree.level)} />
							{#if tree.mine}<em>{tx.mine}</em>{/if}
						</span>
					{/each}
				</div>
				<p class="count">{tx.trees(forest.trees.length)}{#if forest.more}{` ${tx.more(forest.more)}`}{/if}</p>
			{:else}
				<p>{tx.few}</p>
			{/if}
			<span class="cat"><PracticeCat awake={!!forest} /></span>
		</section>

		<section class="ui-card join" aria-labelledby="join">
			{#if page.planted}
				<h2 id="join">{tx.planted}</h2>
				{#if !page.practising}
					<p>{tx.notGrowing}</p>
					<form method="POST" action="?/plant" use:enhance={saving.submit()}>
						<input type="hidden" name="an" value="1" />
						<button class="btn" disabled={saving.busy}>{tx.turnOn}</button>
					</form>
				{/if}
				<form method="POST" action="?/plant" use:enhance={saving.submit()}>
					<button class="btn secondary" disabled={saving.busy}>{tx.remove}</button>
				</form>
			{:else}
				<h2 id="join">{tx.plantTitle}</h2>
				<p>{tx.plantHint}{#if !page.practising}{` ${tx.plantTurnsOn}`}{/if}</p>
				<form method="POST" action="?/plant" use:enhance={saving.submit()}>
					<input type="hidden" name="an" value="1" />
					<button class="btn" disabled={saving.busy}>{tx.plant}</button>
				</form>
			{/if}
			<p class="private"><Icon name="shield" size={16} />{tx.private}</p>
		</section>
	</div>
{/if}

<style>
	.wrap {
		display: grid;
		gap: var(--space-5);
		max-width: 860px;
	}

	.goal,
	.join {
		display: grid;
		gap: var(--space-3);
	}

	h2 {
		font-size: var(--text-lg);
	}

	p {
		margin: 0;
	}

	.hours strong {
		margin-right: var(--space-2);
		font-size: var(--text-xl);
	}

	.bar {
		height: 12px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--ok) 16%, transparent);
	}

	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--ok);
		transition: width 0.4s var(--ease);
	}

	.meadow {
		position: relative;
		padding-bottom: 56px;
		background: linear-gradient(to bottom, var(--surface) 30%, color-mix(in oklab, var(--ok) 18%, var(--surface)));
	}

	.meadow.empty {
		min-height: 160px;
	}

	/* The trees overlap a little, like a forest, and shrink with the screen. */
	.trees {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
		row-gap: var(--space-2);
		align-items: end;
	}

	.tree {
		display: grid;
		justify-items: center;
		margin-inline: -8px;
	}

	.tree em {
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font-size: var(--text-xs);
		font-style: normal;
		font-weight: 600;
	}

	.count {
		margin-top: var(--space-3);
		font-size: var(--text-sm);
	}

	.cat {
		position: absolute;
		right: var(--space-4);
		bottom: var(--space-2);
		--bubble-left: auto;
		--bubble-right: 0;
	}

	.private {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
