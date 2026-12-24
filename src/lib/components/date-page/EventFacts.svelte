<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import FactRow from './FactRow.svelte';
	import type { DateData, FormResult } from './types.ts';

	/** The facts of a date as one calm list: when, where, what it belongs to and what hangs on it. */
	let { data, isConcert, result: form }: { data: DateData; isConcert: boolean; result: FormResult } = $props();

	const orchestraSave = new FormState();
	const location = $derived(data.kind === 'event' ? data.event.location : data.archive.location);
</script>

<ul class="ui-list facts">
	{#if data.kind === 'archive'}
		<li>
			<FactRow icon="calendar">
				<strong>{data.archive.label?.long ?? (data.archive.dateText || t.concert.dateUnknown)}</strong>
			</FactRow>
		</li>
	{/if}
	{#if location}
		<li>
			<FactRow icon="pin" href={data.mapUrl} external={t.concert.map}>
				<strong>{location.split(',')[0].trim()}</strong>
				{#if location.includes(',')}<span>{location.split(',').slice(1).join(',').trim()}</span>{/if}
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && !isConcert && data.concert}
		<li>
			<FactRow icon="link" accent href="/kalender/{encodeURIComponent(data.concert.id)}">
				<span class="over">{t.concert.preparesFor}</span>
				<strong>{data.concert.displayTitle}</strong>
				<span>{data.concert.date.long} · {t.concerts.relative(data.concert.daysUntil)}</span>
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && data.trip}
		<!-- The Konzert- or Probenfahrt this date belongs to (#334). -->
		<li>
			<FactRow icon="suitcase" href="/fahrten/{data.trip.id}">
				<strong>{t.trips.events.partOf(data.trip.title)}</strong>
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && data.duties}
		{@const duties = data.duties}
		<!-- Its Dienste (#298): what's still free, and what the viewer took. -->
		<li>
			<FactRow icon="users" href={duties.href}>
				<span class="over">{t.duties.card}</span>
				<strong>{duties.places ? t.duties.places(duties.places.free, duties.places.needed) : duties.manage ? t.duties.setUp : t.duties.rides}</strong>
				<span>{duties.mine.length ? t.duties.yours(duties.mine.join(', ')) : duties.places ? t.duties.open : duties.manage ? t.duties.setUpHint : t.duties.ridesLead}</span>
				{#if duties.rides.offers || duties.rides.requests}<span>{t.duties.ridesLine(duties.rides.offers, duties.rides.requests)}</span>{/if}
			</FactRow>
		</li>
	{/if}
	{#if data.album}
		{@const album = data.album}
		<!-- Photos and impressions (#66). -->
		<li>
			<FactRow icon="camera" href={album.href}>
				<strong>{t.albumLink.title}</strong>
				<span>{t.albumLink.summary(album.photos, album.videos, album.comments)}</span>
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && data.photos?.players}
		{@const photos = data.photos}
		<!-- Whom not to show in photos and videos (#299): those who said no or haven't answered. -->
		<li>
			<FactRow icon="camera" href={photos.href}>
				<span class="over">{t.photos.date.over}</span>
				<strong>{photos.notAllowed.length ? t.photos.date.notAllowed(photos.notAllowed.length) : t.photos.date.allAllowed}</strong>
				{#if photos.notAllowed.length}<span>{photos.notAllowed.map((player) => player.name).join(', ')}</span>{/if}
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && data.orchestras}
		{@const orchestras = data.orchestras}
		<li>
			<FactRow icon="users">
				<span class="over">{t.concert.orchestras.over}</span>
				<strong>{orchestras.current.length === orchestras.all.length ? t.concert.orchestras.all : orchestras.current.join(' + ')}</strong>
			</FactRow>
			{#if orchestras.canChange}
				<!-- Also afterwards: who saw the rehearsal and who counts for it follow the ticks. -->
				<details class="orchestra-edit" open={!!form?.orchestraError}>
					<summary>{t.concert.orchestras.change}</summary>
					<form method="POST" action="?/orchestras" use:enhance={orchestraSave.submit()}>
						<fieldset>
							<legend class="sr-only">{t.concert.orchestras.over}</legend>
							{#each orchestras.all as name (name)}
								<label class="check"><input type="checkbox" name="orchestra" value={name} checked={orchestras.current.includes(name)} />{name}</label>
							{/each}
						</fieldset>
						<p class="hint">{t.concert.orchestras.hint}</p>
						{#if form?.orchestraError}<p class="msg error" role="alert">{form.orchestraError}</p>{/if}
						<button class="btn secondary small" disabled={orchestraSave.busy}>{t.concert.orchestras.save}</button>
					</form>
				</details>
				{#if form?.orchestrasSaved}<p class="ui-saved orchestra-saved" role="status"><Icon name="check" size={16} />{t.concert.orchestras.saved}</p>{/if}
			{/if}
		</li>
	{/if}
	{#if isConcert && (data.program.ours.length || data.program.partners.length || data.program.organizer)}
		<!-- Who plays it: our orchestras, the choirs and orchestras we give it with, and who organises it when it isn't us. -->
		<li>
			<FactRow icon="users">
				{#if data.program.ours.length || data.program.partners.length}
					<span class="over">{t.partners.over}</span>
					<strong>
						{data.program.ours.join(', ')}{#each data.program.partners as partner, i (partner.name)}{i || data.program.ours.length ? ', ' : ''}{#if partner.website}<a href={partner.website} target="_blank" rel="noopener noreferrer">{partner.name}</a>{:else}{partner.name}{/if}{/each}
					</strong>
					{@const conductors = data.program.partners.filter((partner) => partner.conductor)}
					{#if conductors.length}
						<!-- With one guest its conductor is plain; with several, each by name. -->
						<span>{conductors.map((partner) => (data.program.partners.length > 1 ? `${partner.name}: ` : '') + t.partners.conductor(partner.conductor!)).join(' · ')}</span>
					{/if}
				{/if}
				{#if data.program.organizer}<span>{t.partners.organizedBy(data.program.organizer)}</span>{/if}
			</FactRow>
		</li>
	{/if}
	{#if data.kind === 'event' && data.event.description}
		<!-- The note from the calendar is one more fact, not a section of its own. -->
		<li>
			<FactRow icon="note" top>
				<span class="over">{t.concert.description}</span>
				<span class="description">{data.event.description}</span>
			</FactRow>
		</li>
	{/if}
</ul>

<style>
	.facts {
		margin-bottom: var(--space-6);
	}

	.orchestra-edit {
		padding: 0 var(--space-4) var(--space-3) calc(var(--space-4) + 34px + var(--space-3));
		font-size: var(--text-sm);
	}

	.orchestra-edit summary {
		width: fit-content;
		color: var(--accent);
		font-weight: 600;
		cursor: pointer;
	}

	.orchestra-edit form {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	.orchestra-edit fieldset {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: 0;
		padding: 0;
		border: 0;
	}

	.orchestra-edit .check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 36px;
		cursor: pointer;
	}

	.orchestra-edit .check input {
		width: 18px;
		height: 18px;
		accent-color: var(--accent);
	}

	.orchestra-edit .hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.orchestra-saved {
		margin: 0 var(--space-4) var(--space-3);
	}
</style>
