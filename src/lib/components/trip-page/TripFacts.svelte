<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { countdownTo, daysBetween, formatShortDay } from '#lib/trips/trips.ts';
	import type { TripData } from './types.ts';

	/** The facts at a glance: how long until it starts, until when to answer, how many places, who's behind it. */
	let { data }: { data: TripData } = $props();
	const trip = $derived(data.trip);
	// Until the first day, the day of the trip while it runs; nothing once it's over.
	const countdown = $derived.by(() => {
		const at = countdownTo(trip, data.today);
		if (!at) return null;
		if (at.day !== undefined) return t.trips.countdown.running(at.day, at.of);
		return at.until ? { num: String(at.until), label: t.trips.countdown.days(at.until) } : { num: '', label: t.trips.countdown.today };
	});
</script>

<div class="facts ui-card">
	{#if countdown}
		<p class="countdown">
			{#if countdown.num}<strong>{countdown.num}</strong>{/if}
			<span>{countdown.label}</span>
		</p>
	{/if}
	<dl>
		{#if !trip.past && (trip.signupUntil || !data.open)}
			<div>
				<dt>{t.trips.facts.signup}</dt>
				{#if data.open && trip.signupUntil}
					{@const left = daysBetween(data.today, trip.signupUntil)}
					<dd>{formatShortDay(trip.signupUntil, config.locale)}</dd>
					<dd class="sub" class:soon={left <= 3}>{t.trips.facts.closes(left)}</dd>
				{:else}
					<dd>{t.trips.facts.closed}</dd>
				{/if}
			</div>
		{/if}
		<!-- Of a trip from before the app nobody knows who came along. -->
		{#if !trip.past || data.count}<div>
			<dt>{t.trips.facts.seats}</dt>
			{#if trip.cap && !trip.past}
				<dd>{data.count} / {trip.cap}</dd>
				<dd class="sub">{t.trips.facts.left(trip.cap - data.count)}</dd>
				<dd class="bar" aria-hidden="true"><span style:width="{Math.min(100, (data.count / trip.cap) * 100)}%"></span></dd>
			{:else}
				<dd>{t.trips.signedUp(data.count)}</dd>
			{/if}
		</div>{/if}
		{#if trip.organiserNames.length}
			<div>
				<dt>{t.trips.organisedBy}</dt>
				<dd>{trip.organiserNames.join(', ')}</dd>
			</div>
		{/if}
		<div>
			<dt>{t.trips.forOrchestras}</dt>
			<dd>{trip.orchestras.length ? trip.orchestras.join(', ') : t.trips.allOrchestras}</dd>
		</div>
	</dl>
	{#if trip.note && !trip.past}<p class="note">{trip.note}</p>{/if}
</div>

<style>
	.facts {
		grid-area: facts;
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
	}

	.facts dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-4);
		margin: 0;
	}

	.facts dl > div {
		display: grid;
		align-content: start;
		gap: 2px;
		min-width: 0;
	}

	.facts dt {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.facts dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.facts .sub {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.facts .sub.soon {
		color: var(--warn);
		font-weight: 600;
	}

	.bar {
		display: block;
		height: 6px;
		margin-top: var(--space-1);
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
	}

	.bar > span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width 0.4s var(--ease);
	}

	/* The countdown: a large number over the facts, like a departure board. */
	.countdown {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		grid-column: 1 / -1;
		padding-bottom: var(--space-3);
		border-bottom: 1px solid var(--hairline);
		color: var(--text-muted);
		font-weight: 600;
	}

	.countdown strong {
		color: var(--accent);
		font-size: var(--text-4xl);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.02em;
	}

	.countdown span:only-child {
		color: var(--accent);
		font-size: var(--text-xl);
	}

	/* The rule spans the card; the text keeps a readable line length. */
	.note {
		grid-column: 1 / -1;
		padding-right: max(0px, 100% - 65ch);
		padding-top: var(--space-3);
		border-top: 1px solid var(--hairline);
		line-height: 1.55;
		white-space: pre-line;
	}

	@media (max-width: 480px) {
		.facts {
			padding: var(--space-4);
		}
	}
</style>
