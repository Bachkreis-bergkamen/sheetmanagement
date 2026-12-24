<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatDays } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import TripGlobe from '../TripGlobe.svelte';
	import type { TripData } from './types.ts';

	/**
	 * Where the trip goes: the earth with a pin in each place, and the places in their order.
	 * Pointing at a place or tapping it, or its pin, brings it into focus (by its number).
	 */
	let { trip, focus = $bindable(null) }: { trip: TripData['trip']; focus?: number | null } = $props();
	// The places OpenStreetMap found, for the globe.
	const pinned = $derived(trip.where.flatMap((one, key) => (one.lat !== undefined && one.lon !== undefined ? [{ lat: one.lat, lon: one.lon, name: one.place, key }] : [])));
	const hover = (key: number | null) => (event: PointerEvent) => {
		if (event.pointerType === 'mouse') focus = key;
	};
</script>

<section class="where ui-card" aria-label={t.trips.fields.stops}>
	{#if pinned.length}
		<div class="globe-box"><TripGlobe places={pinned} label={t.trips.where.globe(pinned.map((one) => one.name).join(', '))} bind:focus /></div>
	{/if}
	<ol class="route" onpointerleave={hover(null)}>
		{#each trip.where as stop, i (stop.place + stop.from)}
			<li class:on={focus === i}>
				<span class="dot" aria-hidden="true"></span>
				<button type="button" class="stop" aria-pressed={focus === i} onpointerenter={hover(i)} onclick={() => (focus = focus === i ? null : i)} onfocus={() => (focus = i)}>
					<span class="stop-name">
						{#if stop.flag}<img class="flag" src={stop.flag} alt="" width="20" height="15" />{/if}
						<strong>{stop.place}</strong>
					</span>
					{#if stop.address}<span class="muted">{stop.address}</span>{/if}
					{#if stop.where}<span class="muted">{stop.where}</span>{/if}
				</button>
				<span class="stop-foot">
					{#if stop.from !== trip.firstDay || stop.until !== trip.lastDay}<span class="muted">{formatDays(stop.from, stop.until, config.locale)}</span>{/if}
					{#if stop.lat !== undefined && stop.lon !== undefined}
						<a href="https://www.openstreetmap.org/?mlat={stop.lat}&mlon={stop.lon}#map=15/{stop.lat}/{stop.lon}" target="_blank" rel="noopener noreferrer">{t.trips.where.map}<Icon name="external" size={12} /></a>
					{/if}
				</span>
			</li>
		{/each}
	</ol>
</section>

<style>
	.where {
		grid-area: where;
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
	}

	/* Beside the rest it stays in view. */
	@media (min-width: 880px) {
		.where {
			position: sticky;
			top: calc(var(--header-height) + var(--space-4));
		}
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.globe-box {
		justify-self: center;
		width: min(200px, 70%);
	}

	/* Full width (one column, not too narrow): the globe beside the places. In the side column it sits above. */
	@media (min-width: 560px) and (max-width: 879px) {
		.where:has(.globe-box) {
			grid-template-columns: 160px 1fr;
			align-items: center;
		}

		.globe-box {
			width: 160px;
		}
	}

	.route {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.route li {
		position: relative;
		display: grid;
		gap: 2px;
		padding: var(--space-2) 0 var(--space-2) var(--space-5);
	}

	/* The line between the places, from one dot to the next. */
	.route li + li::before {
		content: '';
		position: absolute;
		top: calc(-1 * var(--space-2) - 2px);
		bottom: calc(100% - var(--space-4) - 4px);
		left: 5px;
		border-left: 2px dotted var(--border);
	}

	.dot {
		position: absolute;
		top: calc(var(--space-2) + 0.45em);
		left: 0;
		width: 12px;
		height: 12px;
		border: 2px solid var(--accent);
		border-radius: 50%;
		background: var(--surface);
		transition:
			background var(--fast) var(--ease),
			transform var(--fast) var(--ease);
	}

	.route li.on .dot {
		background: var(--danger);
		border-color: var(--danger);
		transform: scale(1.25);
	}

	/* The place itself is the button; the map link below it stays a link of its own. */
	.stop {
		display: grid;
		gap: 2px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.stop:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 4px;
		border-radius: var(--radius-s);
	}

	.stop-name {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		line-height: 1.3;
	}

	.flag {
		flex: none;
		width: 20px;
		height: 15px;
		border-radius: var(--radius-hair);
		box-shadow: 0 0 0 1px var(--hairline);
		object-fit: cover;
	}

	.stop-foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin-top: 2px;
	}

	.stop-foot a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	@media (max-width: 480px) {
		.where {
			padding: var(--space-4);
		}
	}
</style>
