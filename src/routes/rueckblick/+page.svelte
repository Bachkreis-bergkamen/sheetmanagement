<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import Title from '#lib/components/Title.svelte';
	import { config } from '#lib/config/index.ts';
	import { dateFormat } from '#lib/events/format.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { MAX_TITLES, yearStory } from '#lib/repertoire/year-story.ts';

	/** "Dein Jahr" (#592): the member's own concerts, rehearsals, pieces and practice of one year. */
	let { data } = $props();
	const look = $derived(data.look);
	const title = $derived(look ? t.myYear.title(look.year) : t.myYear.profileTitle);

	const monthName = (month: number, style: 'long' | 'narrow') => dateFormat(config.locale, { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1)));

	const counts = $derived(
		look
			? [
					{ value: look.concerts.length, label: t.myYear.concerts(look.concerts.length) },
					{ value: look.rehearsals, label: t.myYear.rehearsals(look.rehearsals) },
					{ value: look.pieces, label: t.myYear.pieces(look.pieces) }
				].filter((tile) => tile.value > 0)
			: []
	);
	/** From ten hours on without the minutes, so the number stays on one line. */
	const practised = (seconds: number) => t.practice.duration(seconds < 36_000 ? seconds : seconds - (seconds % 3600));
	/** Practice time stays out of the shared text: it is only ever shown to the member. */
	const shareText = $derived(look ? t.myYear.share(data.orchestraShortName, look.year, counts.map(({ value, label }) => `${value} ${label}`)) : '');

	/** The same year, one thing per screen; the start page's card opens it right away. */
	const slides = $derived(look ? yearStory(look) : []);
	let playing = $state(page.url.searchParams.has('geschichte'));
	const picture = $derived(
		look && {
			title: t.myYear.pictureTitle,
			year: look.year,
			orchestra: t.myYear.story.with(data.orchestraShortName),
			// Shorter than on the tiles: "Stücke" fits beside the others at one size.
			counts: counts.map((tile) => (tile.label === t.myYear.pieces(look.pieces) ? { ...tile, label: t.myYear.picturePieces(look.pieces) } : tile)),
			concerts: look.concerts.slice(0, MAX_TITLES).map(({ concert }) => concert.title)
		}
	);
</script>

<Title {title} />
<PageHeader {title} lead={t.myYear.lead} />

{#if data.years.length > 1}
	<nav class="years" aria-label={t.myYear.years}>
		{#each data.years as year (year)}
			<a href="?jahr={year}" aria-current={year === look?.year ? 'page' : undefined}>{year}</a>
		{/each}
	</nav>
{/if}

{#if !look}
	<p class="ui-placeholder">{t.myYear.empty}</p>
{:else}
	{#if slides.length && picture}
		<button type="button" class="play" onclick={() => (playing = true)}>
			{#if data.brand.look === 'bold'}<img src={data.logo} alt="" />{/if}
			<span class="play-icon"><Icon name="play" size={22} /></span>
			<span class="play-label">{t.myYear.story.play}</span>
		</button>
		{#if playing}
			<!-- Its own chunk: full of motion, and only for those who open it. -->
			{#await import('#lib/components/YearStory.svelte') then { default: YearStory }}
				<YearStory year={look.year} {slides} {picture} {shareText} cover={data.cover} accentDark={data.accentDark} onclose={() => (playing = false)} />
			{/await}
		{/if}
	{/if}
	<ul class="tiles">
		{#each counts as tile (tile.label)}
			<li class="ui-card tile"><strong>{tile.value}</strong><span class="tile-label">{tile.label}</span></li>
		{/each}
		{#if look.practice}
			<li class="ui-card tile"><strong>{practised(look.practice.seconds)}</strong><span class="tile-label">{t.myYear.practised}</span></li>
		{/if}
	</ul>

	{#if look.topComposer || look.practice}
		<ul class="lines">
			{#if look.topComposer}<li><Icon name="music" size={18} />{t.myYear.composer(look.topComposer.name, look.topComposer.pieces)}</li>{/if}
			{#if look.practice}<li><Icon name="clock" size={18} />{t.myYear.practice(look.practice.days, monthName(look.practice.bestMonth, 'long'))}</li>{/if}
		</ul>
	{/if}

	{#if counts.length}
		<section class="ui-card months-card" aria-labelledby="months-title">
			<h2 id="months-title">{t.myYear.monthsTitle}</h2>
			<ol class="months">
				{#each look.months as month, i (i)}
					<li>
						<span class="sr-only">{t.myYear.month(monthName(i, 'long'), month.concerts, month.rehearsals)}</span>
						<span class="dots" aria-hidden="true">
							{#each { length: month.rehearsals }, j (j)}<span class="dot"></span>{/each}
							{#each { length: month.concerts }, j (j)}<span class="dot concert"></span>{/each}
						</span>
						<span class="month-name" aria-hidden="true">{monthName(i, 'narrow')}</span>
					</li>
				{/each}
			</ol>
			<p class="key ui-hint" aria-hidden="true"><span class="dot concert"></span>{t.myYear.concerts(2)}<span class="dot"></span>{t.myYear.rehearsals(2)}</p>
		</section>
	{/if}

	{#if look.debuts.length}
		<section class="ui-card" aria-labelledby="debuts-title">
			<h2 id="debuts-title">{t.myYear.debutsTitle}</h2>
			<p class="ui-hint">{t.myYear.debutsLead}</p>
			{@render pieces(look.debuts)}
		</section>
	{/if}

	{#if look.concerts.length}
		<section class="ui-card" aria-labelledby="concerts-title">
			<h2 id="concerts-title">{t.myYear.concertsTitle}</h2>
			<ol class="concerts">
				{#each look.concerts as { concert } (concert.id)}
					<li>
						<a class="concert-title" href="/kalender/{encodeURIComponent(concert.id)}">{concert.title}</a>
						<span class="ui-hint">{[concert.label, concert.location].filter(Boolean).join(' · ')}</span>
						{#if concert.program.length}{@render pieces(concert.program)}{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	<div class="foot">
		{#if counts.length}<ShareButton class="btn secondary" title={t.myYear.shareTitle(look.year)} text={shareText} url="/rueckblick" />{/if}
		{#if counts.length}<p class="ui-hint">{t.myYear.howCounted}</p>{/if}
	</div>
{/if}

{#snippet pieces(items: { title: string; pieceId?: string }[])}
	<ul class="pieces">
		{#each items as item, i (i)}
			<li>{#if item.pieceId}<a href="/stuecke/{encodeURIComponent(item.pieceId)}">{item.title}</a>{:else}{item.title}{/if}</li>
		{/each}
	</ul>
{/snippet}

<style>
	ul,
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.years {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-5);
	}

	.years a {
		display: grid;
		place-items: center;
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-pill);
		background: var(--surface);
		font-weight: 600;
	}

	.years a[aria-current] {
		border-color: var(--accent);
		background: var(--accent-soft);
	}

	/* The story card in small: always dark, the emblem dim behind (#163). */
	.play {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: 100%;
		min-height: 88px;
		margin-bottom: var(--space-4);
		padding: var(--space-4) var(--space-5);
		overflow: hidden;
		border: 0;
		border-radius: var(--radius-l);
		background: var(--brand-ink);
		box-shadow: inset 0 0 0 1px var(--hairline);
		color: #f2eee4;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.play img {
		position: absolute;
		top: 50%;
		right: -20px;
		width: 200px;
		translate: 0 -50%;
		opacity: 0.2;
	}

	.play-icon {
		position: relative;
		display: grid;
		flex: none;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: var(--accent-dark, var(--brand));
		color: #0b0b0a;
		transition: scale var(--fast) var(--ease);
	}

	.play:hover .play-icon {
		scale: 1.06;
	}

	.play-label {
		position: relative;
		font-family: var(--font-display);
		font-size: var(--text-2xl);
		font-weight: 700;
		line-height: 1.1;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.tile {
		display: grid;
		gap: 2px;
		align-content: end;
		padding: var(--space-4);
	}

	.tile strong {
		color: var(--accent);
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		line-height: 1.1;
	}

	.tile-label {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.lines {
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-5);
	}

	.lines li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.lines :global(svg) {
		flex: none;
		color: var(--accent);
	}

	section {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
		padding: var(--space-4);
	}

	.months {
		display: grid;
		grid-template-columns: repeat(12, 1fr);
		gap: 2px;
	}

	.months li {
		display: grid;
		grid-template-rows: 1fr auto;
		justify-items: center;
		gap: var(--space-2);
		min-height: 72px;
	}

	.dots {
		display: flex;
		flex-flow: column-reverse;
		align-items: center;
		gap: 4px;
	}

	.dot {
		width: 10px;
		height: 10px;
		border: 2px solid var(--accent);
		border-radius: 50%;
	}

	.dot.concert {
		width: 16px;
		height: 16px;
		background: var(--accent);
	}

	.month-name {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.key {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}

	.key .dot:last-of-type {
		margin-left: var(--space-3);
	}

	.concerts {
		display: grid;
		gap: var(--space-4);
	}

	.concerts > li {
		display: grid;
		gap: 2px;
	}

	.concert-title {
		font-weight: 650;
		overflow-wrap: anywhere;
	}

	.concert-title:hover,
	.pieces a:hover {
		color: var(--accent);
	}

	.pieces {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-top: var(--space-1);
	}

	.pieces li {
		padding: 2px 10px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		font-size: var(--text-sm);
	}

	.foot {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
	}
</style>
