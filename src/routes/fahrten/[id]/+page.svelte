<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { tripDates, tripDays } from '#lib/trips/trips.ts';
	import Icon from '#lib/components/Icon.svelte';
	import Title from '#lib/components/Title.svelte';
	import TripHero from '#lib/components/TripHero.svelte';
	import TripArranged from '#lib/components/trip-page/TripArranged.svelte';
	import TripChildren from '#lib/components/trip-page/TripChildren.svelte';
	import TripEdit from '#lib/components/trip-page/TripEdit.svelte';
	import TripEvents from '#lib/components/trip-page/TripEvents.svelte';
	import TripFacts from '#lib/components/trip-page/TripFacts.svelte';
	import TripLinks from '#lib/components/trip-page/TripLinks.svelte';
	import TripParticipants from '#lib/components/trip-page/TripParticipants.svelte';
	import TripRoute from '#lib/components/trip-page/TripRoute.svelte';
	import TripStory from '#lib/components/trip-page/TripStory.svelte';
	import TripSignup from '#lib/components/trip-page/TripSignup.svelte';

	let { data, form } = $props();
	const trip = $derived(data.trip);
	// The place in focus, by its number: hovered or tapped in the route, or its pin tapped on the globe.
	// The globe turns to it and zooms in, and the header shows its picture.
	let focus = $state<number | null>(null);
	const focusPicture = $derived(focus === null ? null : (trip.where[focus]?.picture ?? -1));
	// A past trip opens with how it was, when there's something to tell.
	const told = $derived(trip.past && (!!trip.note || (!!data.album && trip.photos.length > 0)));
	const arranged = $derived(data.arranged.filter((one) => one.room || one.rides.length || one.fee));
</script>

<Title title={trip.title} />

<a class="back" href="/fahrten"><Icon name="back" size={18} />{t.trips.all}</a>

{#snippet heading()}
	<h1>{trip.title}</h1>
	<p class="when">
		<span>{tripDates(trip, config.locale)}</span>
		<span class="sep" aria-hidden="true"></span>
		{#if !trip.known}
			<span>{t.trips.dayCount(tripDays(trip).length)}</span>
			<span class="sep" aria-hidden="true"></span>
		{/if}
		<span>{t.trips.kinds[trip.kind]}</span>
	</p>
{/snippet}

<header class="head" class:plain={!trip.pictures.length}>
	{#if trip.pictures.length}
		<!-- Our own photos and sights of each place, served by the app itself, in turn. -->
		<TripHero pictures={trip.pictures} flags={trip.flags} focus={focusPicture !== null && focusPicture >= 0 ? focusPicture : null}>
			{@render heading()}
		</TripHero>
	{:else}
		{@render heading()}
	{/if}
</header>

{#if data.saved}<p class="msg ok top-msg" role="status"><Icon name="check" size={16} />{t.trips.signup.saved}</p>{/if}
{#if form?.error}<p class="msg error top-msg" role="alert">{form.error}</p>{/if}

<div class="layout" class:told>
	{#if told}<div class="story"><TripStory {data} /></div>{/if}
	<TripFacts {data} />
	{#if trip.where.length}<TripRoute {trip} bind:focus />{/if}
	<div class="main">
		<!-- Not for admin or parent logins, which never come along themselves; nor once it's over, unless one was there. -->
		{#if data.canJoin && (!trip.past || data.mine)}<TripSignup {data} failed={!!form?.error} />{/if}
		{#if data.children.length && !trip.past}<TripChildren children={data.children} />{/if}
		{#each arranged as one (one.fuer)}
			<TripArranged {one} named={data.arranged.length > 1 || !!one.fuer} />
		{/each}
		<TripLinks {data} />
		{#if data.attached.length || data.organises}<TripEvents {data} />{/if}
		{#if data.inside && (!trip.past || data.count)}<TripParticipants {data} />{/if}
	</div>
	{#if data.organises}<TripEdit {data} {form} />{/if}
</div>

<style>
	.head {
		margin-bottom: var(--space-5);
	}

	.head.plain {
		display: grid;
		gap: var(--space-2);
	}

	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		font-size: var(--text-lg);
		font-weight: 600;
	}

	.head.plain .when {
		color: var(--text-muted);
		font-size: var(--text-md);
	}

	/* A small dot between the date, the length and the kind. */
	.sep {
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.6;
	}

	.top-msg {
		margin-bottom: var(--space-4);
	}

	/* Phones: one column, the facts first, then your answer, then the rest.
	   Wide screens: what you do on the left, the facts and the route beside it. */
	.layout {
		display: grid;
		grid-template-areas: 'facts' 'where' 'main' 'edit';
		gap: var(--space-4);
		align-items: start;
	}

	.layout.told {
		grid-template-areas: 'story' 'facts' 'where' 'main' 'edit';
	}

	.story {
		grid-area: story;
		min-width: 0;
	}

	.main {
		grid-area: main;
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}

	@media (min-width: 880px) {
		.layout {
			grid-template-columns: minmax(0, 1fr) 320px;
			grid-template-rows: auto 1fr auto;
			grid-template-areas: 'main facts' 'main where' 'edit .';
			gap: var(--space-4) var(--space-5);
		}

		.layout.told {
			grid-template-rows: auto auto 1fr auto;
			grid-template-areas: 'story facts' 'story where' 'main where' 'edit .';
		}
	}
</style>
