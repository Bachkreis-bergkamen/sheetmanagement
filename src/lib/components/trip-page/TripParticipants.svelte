<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatWeekday, TRIP_ROLES } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import TripPersonRow from './TripPersonRow.svelte';
	import type { TripData, TripPerson } from './types.ts';

	/** Who comes along; for organisers also the waiting list, who hasn't answered and who called off. */
	let { data }: { data: TripData } = $props();
	const saving = new FormState();
	const day = (iso: string) => formatWeekday(iso, config.locale);
</script>

{#snippet people(list: TripPerson[], kind: 'in' | 'waiting' | 'out')}
	<ul class="people">
		{#each list as person (person.email)}
			<TripPersonRow name={person.name} out={kind === 'out'} actions={data.organises ? actions : undefined}>
				{#snippet tag()}
					{#if person.parentPending && kind !== 'out'}<span class="tag warn">{t.trips.participants.parentPending}</span>{/if}
				{/snippet}
				<span class="muted">
					{person.roles.map((role) => t.trips.roles[role]).join(', ')}
					{#if person.arrival}· {t.trips.participants.arrives(day(person.arrival))}{/if}
					{#if person.departure}· {t.trips.participants.leaves(day(person.departure))}{/if}
				</span>
				{#if person.note}<span class="person-note">{person.note}</span>{/if}
			</TripPersonRow>
			{#snippet actions()}
				{#if kind === 'waiting'}
					<form method="POST" action="?/moveUp" use:enhance={saving.submit()}>
						<input type="hidden" name="email" value={person.email} />
						<button class="btn small secondary" disabled={saving.busy}>{t.trips.participants.moveUp}</button>
					</form>
				{/if}
				<form method="POST" action="?/removeParticipant" use:enhance={saving.submit()} onsubmit={askFirst(t.trips.participants.removeConfirm(person.name))}>
					<input type="hidden" name="email" value={person.email} />
					<button class="icon-btn" aria-label="{t.trips.participants.remove}: {person.name}" title={t.trips.participants.remove} disabled={saving.busy}><Icon name="trash" size={16} /></button>
				</form>
			{/snippet}
		{/each}
	</ul>
{/snippet}

<section class="ui-card section">
	<header class="section-head">
		<h2>{t.trips.participants.title}</h2>
		{#if data.overview}
			<p class="muted">
				{[
					t.trips.participants.signedUp(data.count),
					...(data.overview.waiting ? [t.trips.participants.waiting(data.overview.waiting)] : []),
					...(data.overview.cancelled ? [t.trips.participants.cancelled(data.overview.cancelled)] : [])
				].join(' · ')}
			</p>
		{:else}
			<p class="muted">{t.trips.participants.visible}</p>
		{/if}
	</header>
	{#if data.overview}
		<p class="roles">
			{#each TRIP_ROLES.filter((role) => data.overview?.byRole[role]) as role (role)}
				<span class="tag"><strong>{data.overview.byRole[role]}</strong>{t.trips.roles[role]}</span>
			{/each}
		</p>
	{/if}

	{#if data.signedUp.length}
		{@render people(data.signedUp, 'in')}
	{:else}
		<p class="empty">{t.trips.participants.none}</p>
	{/if}

	{#if data.overview}
		{#if data.waiting.length}
			<h3>{t.trips.participants.waitingList}</h3>
			{@render people(data.waiting, 'waiting')}
		{/if}
		{#if data.overview.awaitingParent.length}
			<h3>{t.trips.participants.awaitingParent}</h3>
			<p class="names">{#each data.overview.awaitingParent as name (name)}<span class="name-chip">{name}</span>{/each}</p>
		{/if}
		{#if data.overview.unanswered.length && data.open}
			<h3>{t.trips.participants.unanswered} <span class="count">{data.overview.unanswered.length}</span></h3>
			<p class="names">{#each data.overview.unanswered as name (name)}<span class="name-chip">{name}</span>{/each}</p>
		{/if}
		{#if data.cancelled.length}
			<h3>{t.trips.participants.cancelledList}</h3>
			{@render people(data.cancelled, 'out')}
		{/if}
	{/if}
</section>

<style>
	.section {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	.section-head {
		display: grid;
		gap: 2px;
	}

	h2 {
		font-size: var(--text-lg);
	}

	.section h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.count {
		padding: 0 6px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		letter-spacing: 0;
	}

	.empty {
		padding: var(--space-4);
		border: 1px dashed var(--border);
		border-radius: var(--radius-m);
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-align: center;
	}

	.roles {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.tag {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px var(--space-3);
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		font-size: var(--text-xs);
		font-weight: 500;
	}

	.tag strong {
		font-variant-numeric: tabular-nums;
	}

	.tag.warn {
		padding: 1px var(--space-2);
		background: color-mix(in oklab, var(--warn) 15%, transparent);
		color: var(--warn);
		font-size: var(--text-2xs);
		font-weight: 650;
	}

	.people {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.person-note {
		margin-top: 2px;
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-s);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
		white-space: pre-line;
	}

	.names {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.name-chip {
		padding: 2px var(--space-2);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
	}

	.icon-btn {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	.icon-btn:hover {
		background: color-mix(in oklab, var(--danger) 12%, transparent);
		color: var(--danger);
	}

	.icon-btn:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	@media (max-width: 480px) {
		.section {
			padding: var(--space-4);
		}
	}
</style>
