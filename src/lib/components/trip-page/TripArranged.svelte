<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { formatEuros } from '#lib/trips/organising.ts';
	import { formatWeekday } from '#lib/trips/trips.ts';
	import Icon from '../Icon.svelte';
	import type { TripData } from './types.ts';

	/** What's settled for one person: the bed, the rides, the fee. `named` puts their name above, when there are several. */
	let { one, named }: { one: TripData['arranged'][number]; named: boolean } = $props();
	const o = t.trips.organising;
</script>

<section class="ui-card section arranged">
	{#if named}<h2>{one.name}</h2>{/if}
	<dl>
		{#if one.room}
			<div>
				<dt><Icon name={one.room.kind === 'gastfamilie' ? 'home' : 'bed'} size={16} />{o.stays.yours}</dt>
				<dd>
					<strong>{one.room.name}</strong>
					{#if one.room.with.length}<span class="muted">{o.stays.with(one.room.with.join(', '))}</span>{/if}
					{#if one.room.note}<span class="muted pre">{one.room.note}</span>{/if}
				</dd>
			</div>
		{/if}
		{#each one.rides as ride (ride.leg)}
			<div>
				<dt><Icon name="bus" size={16} />{o.transport.yours(o.transport.legs[ride.leg])}</dt>
				<dd>
					<strong>{ride.name}</strong>
					{#each ride.pickups as pickup, i (i)}<span class="muted">{pickup.time ? `${pickup.time} ` : ''}{pickup.place}</span>{/each}
				</dd>
			</div>
		{/each}
		{#if one.fee}
			<div>
				<dt><Icon name="coins" size={16} />{o.costs.yours}</dt>
				<dd>
					<strong>{formatEuros(one.fee.amount, config.locale)}</strong>
					{#if one.fee.amount > 0}<span class:muted={!!one.fee.paidOn} class:open={!one.fee.paidOn}>{one.fee.paidOn ? o.costs.yourPaid(formatWeekday(one.fee.paidOn, config.locale)) : o.costs.yourOpen}</span>{/if}
				</dd>
			</div>
		{/if}
	</dl>
</section>

<style>
	.section {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	/* What's settled for you: label on the left, the facts beside it. */
	.arranged dl {
		display: grid;
		gap: var(--space-3);
		margin: 0;
	}

	.arranged dl div {
		display: grid;
		grid-template-columns: minmax(130px, 200px) 1fr;
		gap: var(--space-1) var(--space-3);
	}

	.arranged dt {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.arranged dd {
		display: grid;
		gap: 2px;
		margin: 0;
	}

	.arranged .pre {
		white-space: pre-line;
	}

	.arranged .open {
		color: var(--warn);
		font-weight: 600;
	}

	@media (max-width: 520px) {
		.arranged dl div {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 480px) {
		.section {
			padding: var(--space-4);
		}
	}
</style>
