<script lang="ts">
	import { enhance } from '$app/forms';
	import { config } from '#lib/config/index.ts';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatWeekday } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import type { TripData } from './types.ts';

	/** The concerts and rehearsals of the trip, and for organisers which ones belong to it. They stay normal calendar dates and know their trip. */
	let { data }: { data: TripData } = $props();
	const saving = new FormState();
	const when = (event: { day: string; start?: string }) => [formatWeekday(event.day, config.locale), event.start].filter(Boolean).join(' · ');
</script>

<section class="ui-card section">
	<header class="section-head">
		<h2>{t.trips.events.title}</h2>
		<p class="muted">{t.trips.events.lead}</p>
	</header>
	{#if data.attached.length}
		<ul class="events">
			{#each data.attached as event (event.id)}
				<li>
					<a href="/kalender/{event.id}" class:concert={event.type === 'konzert'}>
						<span class="tile"><Icon name={event.type === 'konzert' ? 'music' : 'calendar'} size={16} /></span>
						<span class="body">
							<span class="name">{event.title}</span>
							<span class="muted">{when(event)}</span>
						</span>
						<Icon name="chevron" size={16} />
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{t.trips.events.none}</p>
	{/if}
	{#if data.organises}
		<details class="ui-disclosure pick-events">
			<summary>{t.trips.events.choose}</summary>
			<p class="hint">{t.trips.events.pick}</p>
			{#if data.pickable.length}
				<form method="POST" action="?/events" use:enhance={saving.submit()}>
					{#each data.pickable as event (event.id)}
						<label class="check">
							<input type="checkbox" name="event" value={event.id} checked={event.attached} />
							<span class="name">{event.title}</span>
							<span class="muted">{when(event)}</span>
						</label>
					{/each}
					<div><button class="btn secondary small" disabled={saving.busy}>{t.trips.events.save}</button></div>
				</form>
			{:else}
				<p class="muted">{t.trips.events.noneInWindow}</p>
			{/if}
		</details>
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

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 400;
	}

	.empty {
		padding: var(--space-4);
		border: 1px dashed var(--border);
		border-radius: var(--radius-m);
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-align: center;
	}

	.events {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.events li + li {
		border-top: 1px solid var(--hairline);
	}

	.events a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		color: inherit;
	}

	.events a > :global(svg:last-child) {
		color: var(--text-muted);
	}

	.tile {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-s);
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.concert .tile {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.body {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.name {
		font-weight: 600;
	}

	.pick-events > summary {
		color: var(--accent);
		font-size: var(--text-sm);
	}

	.pick-events form {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-3);
	}

	.check {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-height: 40px;
	}

	.check input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}

	@media (max-width: 480px) {
		.section {
			padding: var(--space-4);
		}
	}
</style>
