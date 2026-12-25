<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { organiserGroups } from '#lib/nav.ts';
	import EventRow from '#lib/components/EventRow.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import WebsiteConcerts from '#lib/components/WebsiteConcerts.svelte';
	import TodoRow from '#lib/components/TodoRow.svelte';

	let { data } = $props();

	/** Phones show this many rows of open work (see .open-work below), so the areas stay close. */
	const PHONE_ITEMS = 3;

	// The same groups as the workspace tabs on their pages, so the area and its pages agree.
	const groups = $derived(organiserGroups(data.groups));
</script>

<Title title={t.organise.title} />
<PageHeader title={t.organise.title} />

{#if data.shortcuts.length}
	<nav class="shortcuts" aria-label={t.organise.shortcuts}>
		{#each data.shortcuts as shortcut (shortcut.href)}
			<a class="btn ghost" href={shortcut.href}><Icon name={shortcut.icon} size={16} />{shortcut.label}</a>
		{/each}
	</nav>
{/if}

<div class="now">
	<section aria-labelledby="offen">
		<div class="head">
			<h2 id="offen">{t.todo.title}</h2>
			{#if data.open > PHONE_ITEMS}<a href="/zu-erledigen">{t.organise.all(data.open)}</a>{/if}
		</div>
		{#if data.items.length}
			<ul class="ui-list open-work">
				{#each data.items as item, index (index)}
					<li><TodoRow {item} today={data.today} showKind /></li>
				{/each}
			</ul>
		{:else}
			<p class="ui-card done"><Icon name="check" size={18} />{t.todo.empty}</p>
		{/if}
	</section>

	{#if data.dates}
		<section aria-labelledby="termine">
			<div class="head">
				<h2 id="termine">{t.organise.next}</h2>
				<a href="/kalender">{t.nav.concerts}</a>
			</div>
			{#if data.dates.length}
				<ul class="ui-list">
					{#each data.dates as { event, answers, tools } (event.id)}
						<li>
							<EventRow {event} />
							{#if answers || tools.length}
								<div class="date-work">
									{#if answers}
										<p class="answers">
											<span class="yes">{t.organise.answers.yes(answers.yes)}</span>
											{#if answers.maybe}<span>{t.organise.answers.maybe(answers.maybe)}</span>{/if}
											{#if answers.no}<span>{t.organise.answers.no(answers.no)}</span>{/if}
										</p>
									{/if}
									{#if tools.length}
										<ul class="tools" aria-label={event.displayTitle}>
											{#each tools as tool (tool.href)}
												<li><a class="btn ghost small" href={tool.href}><Icon name={tool.icon} size={14} />{tool.label}</a></li>
											{/each}
										</ul>
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="ui-card done">{t.organise.noDates}</p>
			{/if}
		</section>
	{/if}
</div>

{#if data.website.length}
	<section class="website" aria-labelledby="website-fehlt">
		<div class="head"><h2 id="website-fehlt">{t.concert.publish.gapsTitle}</h2></div>
		<WebsiteConcerts concerts={data.website} />
	</section>
{/if}

<!-- Every page of organiser work: name and count only, the pages explain themselves. -->
<div class="areas">
	{#each groups as group (group.key)}
		<section aria-labelledby="bereich-{group.key}">
			<h2 class="ui-label" id="bereich-{group.key}">{group.label}</h2>
			<ul class="ui-list tiles">
				{#each group.items as item (item.href)}
					<li>
						<a href={item.href} class="tile">
							<span class="tile-icon"><Icon name={item.icon} size={18} /></span>
							<span class="tile-label">{item.label}</span>
							{#if data.counts[item.href]}<span class="count">{data.counts[item.href]}<span class="sr-only"> {t.nav.open}</span></span>{/if}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.shortcuts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-5);
	}

	/* What's on now: the open work beside the next dates, below each other on phones. */
	.now {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
		gap: var(--space-5) var(--space-4);
		align-items: start;
		margin-bottom: var(--space-6);
	}

	.website {
		margin-bottom: var(--space-6);
	}

	section {
		min-width: 0;
	}

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		margin: 0 var(--space-1) var(--space-3);
	}

	.head h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.head a {
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.head a:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.done {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-muted);
	}

	/* Under a date, in line with its text beside the date block. */
	.date-work {
		display: grid;
		gap: var(--space-2);
		padding: 0 var(--space-4) var(--space-4) calc(var(--space-4) * 2 + 52px);
	}

	.answers {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.answers .yes {
		color: var(--ok);
		font-weight: 600;
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.areas {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: var(--space-5) var(--space-4);
		align-items: start;
	}

	.tile {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 48px;
		padding: var(--space-2) var(--space-4);
		font-weight: 600;
		transition: background var(--fast) var(--ease);
	}

	.tile:hover {
		background: var(--surface-2);
	}

	.tile-icon {
		display: grid;
		flex: none;
		color: var(--accent);
	}

	.tile-label {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.count {
		display: grid;
		place-items: center;
		min-width: 22px;
		height: 22px;
		padding: 0 6px;
		border-radius: var(--radius-pill);
		background: var(--warn);
		color: var(--bg);
		font-size: var(--text-2xs);
		font-weight: 700;
	}

	/* Phones: the shortcuts side by side, the first three things waiting, and the areas two to a row. */
	@media (max-width: 560px) {
		.shortcuts {
			display: grid;
			grid-auto-columns: minmax(0, 1fr);
			grid-auto-flow: column;
		}

		.shortcuts .btn {
			flex-direction: column;
			gap: var(--space-1);
			height: auto;
			padding: var(--space-3) var(--space-1);
			border-radius: var(--radius-m);
			background: var(--surface);
			font-size: var(--text-xs);
			line-height: 1.25;
			text-align: center;
			white-space: normal;
		}

		.open-work > li:nth-child(n + 4) {
			display: none;
		}

		.tiles {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 1px;
			background: var(--hairline);
		}

		.tiles > li {
			border: 0;
			background: var(--surface);
		}

		/* An odd one out takes the whole row. */
		.tiles > li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}

		.tile {
			gap: var(--space-2);
			height: 100%;
			min-height: 52px;
			padding: var(--space-2) var(--space-3);
			font-size: var(--text-sm);
			hyphens: auto;
			line-height: 1.25;
		}
	}
</style>
