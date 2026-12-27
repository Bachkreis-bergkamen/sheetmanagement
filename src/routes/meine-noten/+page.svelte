<script lang="ts">
	import { enhance } from '$app/forms';
	import { afterNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentGlyph from '#lib/components/InstrumentGlyph.svelte';
	import InstrumentPicker from '#lib/components/InstrumentPicker.svelte';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import MyPartsConcert from '#lib/components/MyPartsConcert.svelte';
	import OfflineShelf from '#lib/components/OfflineShelf.svelte';
	import RandomButton from '#lib/components/RandomButton.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { formatDay } from '#lib/events/format.ts';

	let { data, form } = $props();
	let picking = $state(false);
	const showPicker = $derived(picking || !data.choices.length);

	// Focus follows the swap (#509): into the picker when it opens, back to "Ändern" when it closes.
	let prompt = $state<HTMLElement>();
	let changeButton = $state<HTMLButtonElement>();
	async function openPicker() {
		picking = true;
		await tick();
		prompt?.focus();
	}
	async function closePicker() {
		picking = false;
		await tick();
		changeButton?.focus();
	}

	type Shown = (typeof data.concerts)[number];

	/**
	 * One concert at a time, picked in the switcher: the one asked for ("Meine Noten fürs
	 * Herbstkonzert"), else the next with a programme. A tap switches at once; the link it
	 * stands for does the same without JavaScript.
	 */
	let chosen = $state<string | null>(null);
	/** Set by a tap, so only a switch rises in, not the page as it opens. */
	let switched = $state(false);
	const concert = $derived(
		data.concerts.find((each) => each.id === chosen) ?? data.concerts.find((each) => each.id === data.focus) ?? data.concerts[0]
	);
	afterNavigate(() => {
		chosen = null;
		switched = false;
	});

	/** The concert's own address, keeping ?probe and ?instrument: shareable and reloadable. */
	function hrefFor(target: Shown) {
		const url = new URL(page.url.href);
		if (target.kind === 'probe') url.searchParams.delete('konzert');
		else url.searchParams.set('konzert', target.id);
		return `${url.pathname}${url.search}`;
	}

	function choose(event: MouseEvent, target: Shown) {
		// A new tab or window stays the browser's.
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
		event.preventDefault();
		chosen = target.id;
		switched = true;
		replaceState(hrefFor(target), {});
		(event.currentTarget as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
	}

	/** Opened on a later concert: its card in the middle of the switcher, without moving the page. */
	function centred(strip: HTMLElement) {
		const card = strip.querySelector<HTMLElement>('[aria-current="page"]');
		if (card) strip.scrollLeft = card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2;
	}

	/** "in 25 Tagen" while it's ahead, as the block beside it has the day; else the date with its year. */
	const when = (item: Shown) =>
		item.day && item.days !== undefined && item.days >= 0 ? t.concerts.relative(item.days) : item.jump;
</script>

<Title title={t.myParts.title} />
<!-- The lead only before the instrument is known; afterwards it's a line every visit (#504). -->
<PageHeader title={t.myParts.title} lead={data.choices.length ? undefined : t.myParts.lead} />

{#if data.status === 'pausiert' || data.status === 'inaktiv'}
	<p class="msg info status">
		{data.status === 'pausiert' ? t.myParts.paused(data.pausedUntil && formatDay(data.pausedUntil, config.locale)) : t.myParts.inactive}
		<a href="/profil/angaben">{t.myParts.profileHint}</a>
	</p>
{/if}

<div class="controls" data-tour="instrument">
	{#if showPicker}
		<form
			class="picker"
			method="POST"
			action="?/save"
			use:enhance={() =>
				async ({ update }) => {
					await update({ reset: false });
					// Saved: back on the chip, focus on "Ändern" (#509); a first pick too.
					if (data.choices.length) await closePicker();
				}}
		>
			<p class="muted wide" tabindex="-1" bind:this={prompt}>
				{data.unknown ? t.myParts.unknownInstrument(data.unknown) : t.myParts.pickInstruments}
			</p>
			<div class="wide">
				{#key data.label}
					<InstrumentPicker choices={data.choices} instruments={data.instruments} common={data.common} required />
				{/key}
			</div>
			<button class="btn">{t.myParts.save}</button>
			{#if data.choices.length}<button class="btn ghost" type="button" onclick={closePicker}>{t.reports.cancel}</button>{/if}
		</form>
	{:else}
		<div class="chip">
			<span class="glyph">
				{#if data.choices[0]}<InstrumentGlyph glyph={glyphOf(data.choices[0].instrument)} size={20} />{:else}<Icon name="user" size={16} />{/if}
			</span>
			<strong>{data.label}</strong>
			<button class="link" bind:this={changeButton} onclick={openPicker}>{t.myParts.change}</button>
			{#if form?.saved}
				<span class="saved" role="status"
					><Icon name="check" size={14} />{t.myParts.saved}{#if data.canMerge}<span class="everywhere">{t.myParts.savedEverywhere}</span>{/if}</span
				>
			{/if}
		</div>
	{/if}
</div>

{#if data.concerts.length > 1}
	<!-- One card per concert (and the rehearsal asked for); the chosen one is shown below. -->
	<nav class="switcher" aria-label={t.myParts.jumpTo}>
		<ul use:centred>
			{#each data.concerts as item (item.id)}
				<li>
					<a
						class="card {item.kind}"
						href={hrefFor(item)}
						aria-current={item.id === concert?.id ? 'page' : undefined}
						onclick={(event) => choose(event, item)}
					>
						{#if item.day}
							<span class="sr-only">{item.jump}</span>
							<span class="date" aria-hidden="true">
								<span class="day">{item.day}</span>
								<span class="month">{item.month}</span>
							</span>
						{/if}
						<span class="text">
							<span class="name">{item.title}</span>
							<span class="when">{when(item)}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}

{#if !concert}
	<p class="msg info">{t.myParts.noConcert}</p>
{:else}
	{#key concert.id}
		<div class="stage" class:rise={switched}>
			{#if concert.id === data.last}<p class="msg info">{t.myParts.lastConcert}</p>{/if}
			<MyPartsConcert {concert} label={data.label} sections={data.sections} canMerge={data.canMerge} practiceList={data.practiceList} showDate={data.concerts.length < 2} />
		</div>
	{/key}
{/if}

<!-- Seldom needed, so after the parts rather than above them. -->
{#if !showPicker}
	<div class="ways">
		<RandomButton />
		{#if data.features.polls && page.data.user && data.status !== 'pausiert' && data.status !== 'inaktiv'}
			<a class="btn secondary small" href="/termine/stimmprobe"><Icon name="users" size={16} />{t.sectionals.title}</a>
		{/if}
	</div>
{/if}

<!-- Everything kept on this device, from any concert: one quiet line under the programme (#302). -->
<div class="shelf">
	<OfflineShelf offline={data.features.offline} />
</div>

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-6);
	}

	.picker {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
		padding: var(--space-5);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.picker .wide {
		flex-basis: 100%;
	}

	/* What the member plays: the folder's name tag, with a way to change it. */
	.chip {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-height: var(--tap);
		padding: 0 var(--space-4) 0 var(--space-1);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.glyph {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--surface);
	}

	.link {
		min-height: 32px;
		padding: 0 var(--space-1);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.saved {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		color: var(--ok);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* The concerts side by side, swiped on a phone: a date block and the name on each card. */
	.switcher {
		margin: 0 calc(-1 * var(--space-4)) var(--space-5);
	}

	.switcher ul {
		display: flex;
		gap: var(--space-2);
		margin: 0;
		padding: var(--space-1) var(--space-4);
		list-style: none;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-padding-inline: var(--space-4);
		scroll-snap-type: x proximity;
		scrollbar-width: none;
	}

	.switcher ul::-webkit-scrollbar {
		display: none;
	}

	.switcher li {
		flex: none;
		scroll-snap-align: start;
	}

	.card {
		/* Holds the words for screen readers, which would widen the page from outside the scrolling row. */
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 64px;
		max-width: 264px;
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-2);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		color: var(--text);
		transition:
			background var(--fast) var(--ease),
			border-color var(--fast) var(--ease),
			transform var(--fast) var(--ease);
	}

	.card:hover {
		border-color: var(--border);
	}

	.card:active {
		transform: scale(0.97);
	}

	.card[aria-current='page'] {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	.date {
		display: grid;
		justify-items: center;
		align-content: center;
		flex: none;
		width: 44px;
		height: 48px;
		border-radius: var(--radius-control);
		background: color-mix(in oklab, var(--text-muted) 12%, transparent);
		color: var(--text-muted);
		line-height: 1.1;
	}

	.card.konzert .date {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.day {
		font-size: var(--text-xl);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.month {
		font-size: var(--text-2xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.text {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.everywhere {
		color: var(--text-muted);
		font-weight: 400;
	}

	.picker [tabindex='-1']:focus {
		outline: none;
	}

	/* Two lines, so a long name ("Sommerkonzert in der Martin-Luther-Kirche") still reads (#511). */
	.name {
		display: -webkit-box;
		overflow: hidden;
		font-weight: 600;
		line-height: 1.25;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.card[aria-current='page'] .name {
		color: var(--accent);
	}

	.when {
		overflow: hidden;
		color: var(--text-muted);
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A switch rises in, so the eye follows the change; the page's own opening does the rest. */
	.stage.rise {
		animation: rise 0.25s var(--ease);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	.shelf {
		margin-top: var(--space-6);
	}

	.shelf:empty {
		display: none;
	}

	.msg {
		margin-bottom: var(--space-4);
	}

	.status {
		flex-wrap: wrap;
	}

	.status a {
		color: var(--accent);
		font-weight: 600;
	}

	.muted {
		color: var(--text-muted);
		font-weight: 400;
	}
</style>
