<script lang="ts">
	import { foldPast } from '#lib/events/date-page.ts';
	import * as t from '#lib/i18n/texts.ts';
	import EventRow from '../EventRow.svelte';
	import Icon from '../Icon.svelte';
	import Section from './Section.svelte';
	import type { EventData } from './types.ts';

	/** A concert's rehearsals, each with what's planned for it. */
	let {
		data,
		inlineTools,
		planSaved
	}: {
		data: EventData;
		/** The planners' links belong here only where there's no "Planung" to keep them in. */
		inlineTools: boolean;
		/** The rehearsal plan was just saved. */
		planSaved: boolean;
	} = $props();

	const { folded, shown } = $derived(foldPast(data.rehearsals));
</script>

{#snippet planners()}
	{#if data.addRehearsalUrl}<a href={data.addRehearsalUrl}><Icon name="plus" size={16} />{t.concert.addRehearsal}</a>{/if}
	{#if data.rehearsalPlan.editUrl}<a href={data.rehearsalPlan.editUrl}><Icon name="edit" size={16} />{t.rehearsalPlan.edit}</a>{/if}
{/snippet}

{#snippet rehearsalList(list: typeof data.rehearsals)}
	<ul class="ui-list">
		{#each list as rehearsal (rehearsal.id)}
			<li>
				<EventRow event={rehearsal} />
				{#if rehearsal.planned.length}
					<!-- What's on, each piece one tap away. -->
					<ul class="planned" aria-label={t.rehearsalPlan.title}>
						{#each rehearsal.planned as item, i (i)}
							<li>
								{#if item.pieceId}
									<a class="chip" href="/stuecke/{encodeURIComponent(item.pieceId)}">{item.title}</a>
								{:else}
									<span class="chip">{item.title}</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<Section title={t.concert.rehearsals} actions={(data.rehearsalPlan.editUrl || data.addRehearsalUrl) && inlineTools ? planners : undefined}>
	{#if planSaved}<p class="ui-saved" role="status"><Icon name="check" size={16} />{t.rehearsalPlan.saved}</p>{/if}
	{#if data.rehearsals.length}
		{#if folded.length}
			<details class="past-rehearsals">
				<summary><Icon name="chevron" size={16} />{t.concert.pastRehearsals(folded.length)}</summary>
				{@render rehearsalList(folded)}
			</details>
		{/if}
		{@render rehearsalList(shown)}
	{:else}
		<p class="ui-placeholder">{t.concert.noRehearsals}</p>
	{/if}
	{#if data.attendance?.kind === 'concert' && data.attendance.mine}
		<p class="note mine"><Icon name="users" size={16} /><span>{t.attendance.mine(data.attendance.mine.present, data.attendance.mine.of)}</span></p>
	{/if}
</Section>

<style>
	.note.mine {
		margin-top: var(--space-3);
	}

	.note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-3) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-md);
	}

	.note :global(svg) {
		flex: none;
		color: var(--accent);
	}

	/* Indented to line up with the rehearsal's title, past its date tile. */
	.past-rehearsals {
		margin-bottom: var(--space-3);
	}

	.past-rehearsals summary {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 32px;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	.past-rehearsals summary::-webkit-details-marker {
		display: none;
	}

	.past-rehearsals summary :global(svg) {
		transition: transform var(--fast) var(--ease);
	}

	.past-rehearsals[open] summary :global(svg) {
		transform: rotate(90deg);
	}

	.past-rehearsals[open] {
		margin-bottom: var(--space-4);
		opacity: 0.85;
	}

	.planned {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: calc(-1 * var(--space-2)) 0 0;
		padding: 0 var(--space-4) var(--space-3) calc(52px + 2 * var(--space-4));
		list-style: none;
	}

	.chip {
		display: inline-block;
		max-width: 100%;
		padding: 3px 10px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text);
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	a.chip:hover {
		background: var(--accent-soft);
		color: var(--accent);
	}

	@media (max-width: 480px) {
		.planned {
			padding-left: var(--space-4);
		}
	}
</style>
