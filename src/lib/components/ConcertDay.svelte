<script lang="ts">
	import { onMount } from 'svelte';
	import { config } from '#lib/config/index.ts';
	import { minuteOfDay, standing, type Station, type StationKind } from '#lib/events/concert-day.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { readLocalJson, writeLocalJson } from '#lib/local-storage.ts';
	import Icon, { type IconName } from './Icon.svelte';

	/**
	 * The start page's first card on the day of a concert: the poster's black band with the time
	 * left until what comes next, the day's stations, and what to pack, to tick off. Counted on the
	 * device, so it goes on in a hall without reception.
	 */
	interface Props {
		event: { id: string; displayTitle: string; location?: string };
		day: { stations: Station[]; minute: number; wear?: string; note?: string; pack: string[]; mapUrl?: string };
		/** The orchestra's logo behind the title, in the bold look. */
		emblem?: string;
	}
	let { event, day, emblem }: Props = $props();

	const tx = t.concertDay;
	const ICONS: Record<StationKind, IconName> = { duty: 'users', rehearsal: 'music', arrive: 'pin', start: 'sparkle', end: 'home' };

	// The server's minute first, so both draw the same; then the device's own clock.
	// svelte-ignore state_referenced_locally
	let minute = $state(day.minute);
	onMount(() => {
		const tell = () => (minute = minuteOfDay(new Date(), config.timeZone));
		tell();
		const timer = setInterval(tell, 10_000);
		document.addEventListener('visibilitychange', tell);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', tell);
		};
	});

	const now = $derived(standing(day.stations, minute));
	const next = $derived<Station | undefined>(day.stations[now.next]);
	const nameOf = (station: Station) => station.name ?? (station.kind === 'arrive' || station.kind === 'start' || station.kind === 'end' ? tx.stations[station.kind] : '');

	/** Ticked on this device, for this concert only: the next one's bag is empty again. */
	const PACKED_KEY = 'eingepackt';
	const items = $derived([tx.music, ...day.pack]);
	let packed = $state<string[]>([]);
	$effect(() => {
		const kept = readLocalJson(PACKED_KEY) as { event?: string; items?: unknown } | undefined;
		packed = kept?.event === event.id && Array.isArray(kept.items) ? kept.items.map(String) : [];
	});
	function pack(item: string, on: boolean) {
		packed = on ? [...packed, item] : packed.filter((other) => other !== item);
		writeLocalJson(PACKED_KEY, { event: event.id, items: packed });
	}
	const allPacked = $derived(items.every((item) => packed.includes(item)));
	const url = $derived(`/kalender/${encodeURIComponent(event.id)}`);
</script>

<div class="band" class:poster={!!emblem}>
	{#if emblem}<img src={emblem} alt="" />{/if}
	<p class="today">{tx.today}</p>
	<h2><a href={url} data-tour="next">{event.displayTitle}</a></h2>
	{#if now.playing}
		<p class="cheer">{tx.playing}</p>
	{:else if next}
		<p class="left"><span class="until">{tx.until[next.kind](nameOf(next))}</span><strong>{tx.left(now.left)}</strong></p>
	{:else}
		<p class="cheer">{tx.over}</p>
	{/if}
</div>

<ol class="stations" aria-label={tx.plan}>
	{#each day.stations as station, i (`${station.kind} ${station.at} ${station.name ?? ''}`)}
		<li class:done={i < now.next} class:next={i === now.next} aria-current={i === now.next ? 'step' : undefined}>
			<time datetime={station.time}>{station.time}</time>
			<span class="mark"><Icon name={i < now.next ? 'check' : ICONS[station.kind]} size={14} /></span>
			<span class="what">
				{#if station.href}<a href={station.href}><strong>{nameOf(station)}</strong></a>{:else}<strong>{nameOf(station)}</strong>{/if}
				{#if i < now.next}<span class="sr-only">{tx.done}</span>{/if}
				{#if station.detail}<span class="detail">{station.detail}</span>{/if}
			</span>
		</li>
	{/each}
</ol>

{#if day.wear || day.note}
	<ul class="facts">
		{#if day.wear}<li><strong>{tx.wear}:</strong> {day.wear}</li>{/if}
		{#if day.note}<li><strong>{tx.note}:</strong> {day.note}</li>{/if}
	</ul>
{/if}

<fieldset class="pack">
	<legend>{tx.pack}</legend>
	{#each items as item (item)}
		<label class:in={packed.includes(item)}>
			<input type="checkbox" checked={packed.includes(item)} onchange={(change) => pack(item, change.currentTarget.checked)} />
			<span>{item}</span>
		</label>
	{/each}
	<p class="all" role="status">{#if allPacked}<Icon name="check" size={16} />{tx.packed}{/if}</p>
</fieldset>

<div class="ways">
	{#if day.mapUrl}<a class="btn secondary" href={day.mapUrl} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={18} />{tx.route}</a>{/if}
	<a class="btn ghost" href={url}>{tx.details}</a>
</div>

<style>
	/* The concert page's black band (EventHead.svelte), to the edges of the card. */
	.band {
		position: relative;
		display: grid;
		gap: var(--space-1);
		/* The card's own padding (.next on the start page), narrower at the sides on a phone. */
		--side: var(--space-5);
		margin: calc(-1 * var(--space-5)) calc(-1 * var(--side)) 0;
		padding: var(--space-5) var(--side);
		overflow: clip;
		border-radius: var(--radius-l) var(--radius-l) 0 0;
		background: var(--brand-ink);
		box-shadow: inset 0 0 0 1px var(--hairline);
		color: #f2eee4;
	}

	.band img {
		position: absolute;
		top: 50%;
		right: -15%;
		width: min(75%, 340px);
		translate: 0 -50%;
		opacity: 0.14;
		pointer-events: none;
	}

	.band > :not(img) {
		position: relative;
	}

	.today,
	.until {
		font-weight: 600;
	}

	h2 {
		color: var(--accent-dark, var(--brand));
		font-family: var(--font-display);
		font-size: var(--text-date);
		line-height: 1.1;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.poster h2 {
		font-family: var(--font-script);
		font-size: var(--text-script);
		font-weight: 400;
		letter-spacing: 0;
	}

	.left {
		display: grid;
		margin-top: var(--space-3);
	}

	.left strong {
		font-family: var(--font-display);
		font-size: var(--text-headline);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	.cheer {
		margin-top: var(--space-3);
		font-family: var(--font-display);
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
	}

	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.stations li {
		position: relative;
		display: grid;
		grid-template-columns: 3.25rem 28px minmax(0, 1fr);
		gap: var(--space-3);
		padding-bottom: var(--space-4);
	}

	.stations li:last-child {
		padding-bottom: 0;
	}

	/* The line from one station to the next. */
	.stations li:not(:last-child)::before {
		position: absolute;
		top: 28px;
		bottom: 0;
		left: calc(3.25rem + var(--space-3) + 13px);
		width: 2px;
		background: var(--border);
		content: '';
	}

	.stations li.done:not(:last-child)::before {
		background: var(--ok);
	}

	time {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
		line-height: 28px;
		text-align: right;
	}

	.mark {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.next .mark {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.done .mark {
		background: color-mix(in oklab, var(--ok) 16%, var(--surface));
		color: var(--ok);
	}

	.done time,
	.done .what {
		color: var(--text-muted);
	}

	.what {
		display: grid;
		align-content: center;
		min-height: 28px;
		overflow-wrap: anywhere;
	}

	.what strong {
		font-weight: 600;
	}

	.what a:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.detail {
		color: var(--text-muted);
		font-size: var(--text-md);
	}

	.facts {
		display: grid;
		gap: 2px;
		font-size: var(--text-md);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	.pack {
		display: grid;
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border: 0;
		border-radius: var(--radius-m);
		background: var(--surface-2);
	}

	/* A legend sits on the fieldset's edge; floated it is the first line inside. */
	.pack legend {
		float: left;
		padding: 0;
		font-weight: 600;
	}

	.pack label {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		cursor: pointer;
	}

	.pack input {
		flex: none;
		width: 22px;
		height: 22px;
		accent-color: var(--accent);
	}

	.pack .in span {
		color: var(--text-muted);
		text-decoration: line-through;
	}

	.all {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-weight: 600;
	}

	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	@media (max-width: 720px) {
		.band {
			--side: var(--space-4);
		}
	}
</style>
