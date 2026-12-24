<script lang="ts">
	import { page } from '$app/state';
	import { splitTrailingEmoji } from '#lib/events/format.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import ShareButton from '../ShareButton.svelte';
	import type { DateData } from './types.ts';

	/**
	 * The head of a date's page: when at a glance, its name, and the one main action beside sharing.
	 * A concert's is its poster in small, as on the website (#628): black, the emblem behind, the
	 * title in gold script. Rehearsals stay plain, so a concert stands out.
	 */
	let {
		data,
		title,
		partsUrl,
		shareText,
		edit
	}: {
		data: DateData;
		title: string;
		/** The member's parts for this date: the page's one main action. */
		partsUrl: string | undefined;
		shareText: string;
		/** The form that changes this date, for those who may. */
		edit: { open: boolean; toggle: () => void } | undefined;
	} = $props();

	/** Friends and family (#608): only for a published concert ahead. */
	const invite = $derived(data.kind === 'event' ? data.invite : null);
	let inviting = $state(false);

	const poster = $derived(page.data.brand?.look === 'bold' && (data.kind === 'archive' || data.event.type === 'konzert'));

	const [titleStart, titleEnd] = $derived(splitTrailingEmoji(title));
</script>

<header class:poster class="head {data.kind === 'event' ? data.event.type : 'konzert'}" class:past={data.kind === 'event' && data.event.past}>
	<!-- When at a glance: the date as a tile, like in the calendar's list. -->
	{#if poster}
		<img class="emblem" src={page.data.logo} alt="" />
	{:else if data.kind === 'event'}
		<span class="tile" aria-hidden="true">
			<span class="weekday">{data.event.date.weekday}</span>
			<span class="day">{data.event.date.day}</span>
			<span class="month">{data.event.date.month}</span>
		</span>
	{/if}
	<div class="head-text">
		<h1>{titleStart}{#if titleEnd}<span class="keep" class:plain={poster}>{titleEnd}</span>{/if}</h1>
		<!-- The title leads; the type is said again only when the title doesn't say it. -->
		{#if data.kind === 'event'}
			{@const type = t.concerts.types[data.event.type]}
			<p class="when">
				{#if !title.toLowerCase().includes(type.toLowerCase())}<span class="type">{type}</span>{' · '}{/if}
				{data.event.date.long} · {data.event.date.time || t.concerts.allDay}
				{#if !data.event.past}{' · '}<span class="relative">{t.concerts.relative(data.event.daysUntil)}</span>{/if}
				{#if data.event.tentative}<span class="tentative">{t.concerts.tentative}</span>{/if}
			</p>
		{:else}
			<p class="when"><span class="type">{t.concert.archive}</span></p>
		{/if}
	</div>
	<div class="head-actions">
		{#if partsUrl}
			<a class="btn" href={partsUrl}><Icon name="parts" size={18} />{t.nav.myParts}</a>
		{/if}
		<div class="ui-actions">
			{#if edit}
				<button type="button" aria-expanded={edit.open} onclick={edit.toggle}><Icon name="edit" size={16} />{t.calendar.edit.open}</button>
			{/if}
			{#if invite}<button type="button" onclick={() => (inviting = true)}><Icon name="mail" size={16} />{t.concertInvite.title}</button>{/if}
			<ShareButton {title} text={shareText} url={page.url.pathname} />
			{#if data.visitorPage}<a href={data.visitorPage}><Icon name="globe" size={16} />{t.concert.asVisitor}</a>{/if}
			<!-- Where it came from: a quiet way out, beside sharing rather than among the facts. -->
			{#if data.kind === 'event' && data.event.url}
				<a href={data.event.url} target="_blank" rel="noopener noreferrer"><Icon name="calendar" size={16} />{t.concert.openInCalendar}</a>
			{/if}
		</div>
	</div>
</header>

{#if invite && inviting}
	<!-- Its own chunk: few open it, and it draws a poster. -->
	{#await import('./ConcertInvite.svelte') then { default: ConcertInvite }}
		<ConcertInvite {invite} onclose={() => (inviting = false)} />
	{/await}
{/if}

<style>
	.head {
		--tone: color-mix(in oklab, var(--ok) 80%, var(--text));
		display: grid;
		grid-template-columns: auto 1fr;
		grid-template-areas: 'tile text' 'actions actions';
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-5);
	}

	.head.konzert {
		--tone: var(--accent);
	}

	.head.generalprobe {
		--tone: var(--warn);
	}

	.head-text {
		grid-area: text;
		display: grid;
		justify-items: start;
		gap: var(--space-1);
		min-width: 0;
	}

	/* The poster: the same black band as the start page's story card, in both schemes. */
	.poster::before {
		content: '';
		grid-area: text;
		align-self: stretch;
		border-radius: var(--radius-l);
		background: var(--brand-ink);
		/* On the dark page the band would melt into the background without an edge. */
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	.head.poster {
		grid-template-columns: minmax(0, 1fr);
		grid-template-areas: 'text' 'actions';
	}

	.poster .emblem {
		grid-area: text;
		align-self: center;
		justify-self: end;
		width: min(60%, 360px);
		/* Taller than the band: it is cut off there, and never makes the band higher. */
		height: 0;
		min-height: 100%;
		border-radius: var(--radius-l);
		object-fit: cover;
		/* Dimmer than on the start page: small text in the accent crosses it. */
		opacity: 0.12;
		pointer-events: none;
	}

	.poster .head-text {
		position: relative;
		gap: var(--space-2);
		padding: var(--space-6) var(--space-6) var(--space-5);
	}

	.poster h1 {
		color: var(--accent-dark, var(--brand));
		font-family: var(--font-script);
		font-size: var(--text-script);
		font-weight: 400;
		letter-spacing: 0;
		line-height: 1.1;
	}

	/* An emoji at the end of the name, not in the script's size. */
	.poster h1 .plain {
		font-family: var(--font);
		font-size: 0.6em;
	}

	.poster .when,
	.poster .relative {
		color: #f2eee4;
	}

	.head.poster .when .type,
	.poster:not(.past) .relative {
		color: var(--accent-dark, var(--brand));
	}

	.poster .tentative {
		background: color-mix(in oklab, #f2eee4 16%, transparent);
		color: #f2eee4;
	}

	/* An archive concert has no tile: its text takes the whole row. */
	.head-text:first-child {
		grid-column: 1 / -1;
	}

	.head h1 {
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	.head h1 .keep {
		white-space: nowrap;
	}

	.when {
		color: var(--text-muted);
		font-size: var(--text-md);
	}

	.tile {
		grid-area: tile;
		display: grid;
		justify-items: center;
		align-self: start;
		width: 68px;
		padding: var(--space-2) 0;
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
		color: var(--tone);
		line-height: 1.1;
	}

	.head.konzert:not(.past) .tile {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	/* Over: a quieter tile, still readable. */
	.head.past {
		--tone: var(--text-muted);
	}

	.tile .weekday,
	.tile .month {
		font-size: var(--text-2xs);
		font-weight: 650;
		text-transform: uppercase;
	}

	.tile .day {
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		font-weight: 600;
	}

	@media (max-width: 480px) {
		.poster .head-text {
			padding: var(--space-5) var(--space-4) var(--space-4);
		}

		.tile {
			width: 56px;
		}

		.tile .day {
			font-size: var(--text-2xl);
		}
	}

	.when .type {
		font-weight: 600;
	}

	.head.konzert .when .type {
		color: var(--accent);
	}

	.head.generalprobe .when .type {
		color: var(--warn);
	}

	.tentative {
		display: inline-block;
		margin-left: var(--space-2);
		padding: 0 8px;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--warn) 14%, transparent);
		color: var(--warn);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.relative {
		white-space: nowrap;
		color: var(--text);
		font-weight: 600;
	}

	.head-actions {
		grid-area: actions;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-5);
		margin-top: var(--space-2);
	}
</style>
