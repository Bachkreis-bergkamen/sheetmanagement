<script lang="ts">
	import SeasonMark from '#lib/components/SeasonMark.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import AlbumRecall from '#lib/components/AlbumRecall.svelte';
	import ConcertDay from '#lib/components/ConcertDay.svelte';
	import BuddyCard from '#lib/components/BuddyCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import InstallHint from '#lib/components/InstallHint.svelte';
	import SignupAnswers from '#lib/components/SignupAnswers.svelte';
	import Title from '#lib/components/Title.svelte';
	import { ORGANISER_HUB, organiserGroups } from '#lib/nav.ts';
	import { dateInfoLines, type DateInfo } from '#lib/events/date-info.ts';
	import { pendingAnswers } from '#lib/offline/answers.svelte.ts';
	import { tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Answer } from '#lib/signups/signups.ts';
	import type { ShownEvent } from '#lib/events/schedule.ts';
	import { dateFormat, splitTrailingEmoji } from '#lib/events/format.ts';
	import { config } from '#lib/config/index.ts';
	import { newsLine } from '#lib/music/news-line.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { RECALL_KEY } from '#lib/album/recall.ts';
	import { readLocal, writeLocal } from '#lib/local-storage.ts';
	import { tour } from '#lib/tour/state.svelte.ts';

	let { data } = $props();

	/** "28. Nov.", when music was put in the archive. */
	const addedDay = (at: string) => dateFormat(config.locale, { day: 'numeric', month: 'short', timeZone: config.timeZone }).format(new Date(at));

	/** A few pieces as chips; the whole list is one click away on the event's page. */
	const CHIPS = 4;
	/** "Städtisches Gymnasium Bergkamen, Hubert-Biernat-Straße 1, …" → the venue's name. */
	const venue = (location: string) => location.split(',')[0].trim();
	const eventUrl = (event: ShownEvent) => `/kalender/${encodeURIComponent(event.id)}`;
	/** "Samstag, 31. Oktober 2026" → "Samstag, 31. Oktober": the year is this one or the next. */
	const dateHeading = (event: ShownEvent) => event.date.long.replace(/,?\s*\d{4}$/, '');
	/** "Samstag, 31. Oktober 2026" → "Samstag", for the question over the answers. */
	const dayName = (event: ShownEvent) => event.date.long.split(',')[0];

	/** Answered dates show one short line (#214); "ändern" brings the buttons back for that date. */
	const changing = new SvelteSet<string>();

	/** Said to screen readers once an answer is saved: the buttons it was given with are gone by then. */
	let said = $state('');
	/** The answers of one date, buttons or the answered line, wherever the layout put them. */
	const answersOf = (id: string) => `[data-answers="${CSS.escape(id)}"]`;

	/** Answered: the keyboard goes on from "ändern", where the buttons were, and the answer is said. */
	async function saved(event: ShownEvent, answer: Answer) {
		said = '';
		await tick();
		said = `${t.signups.status[answer]} · ${event.displayTitle}`;
		document.querySelector<HTMLElement>(`${answersOf(event.id)} .link`)?.focus();
	}

	/** "ändern": the buttons come back, the keyboard on the answer given. */
	async function change(event: ShownEvent) {
		changing.add(event.id);
		await tick();
		const answers = answersOf(event.id);
		(document.querySelector<HTMLElement>(`${answers} [aria-pressed='true']`) ?? document.querySelector<HTMLElement>(`${answers} button`))?.focus();
	}

	const firstName = $derived(data.user?.name.split(' ')[0] ?? '');

	/**
	 * The next rehearsal and the next concert, whichever comes first on top. The first one is
	 * read at the top of the page and acted on in the dock above the tab bar; the other follows.
	 */
	const upNext = $derived(
		[
			data.nextRehearsal && {
				kind: 'probe' as const,
				event: data.nextRehearsal,
				// "für Herbstkonzert" only when the title doesn't already say it.
				note:
					data.rehearsalFor && !data.nextRehearsal.displayTitle.toLowerCase().includes(data.rehearsalFor.toLowerCase())
						? t.concerts.forConcert(data.rehearsalFor)
						: undefined,
				piecesLabel: t.rehearsalPlan.title,
				pieces: data.rehearsing,
				partsUrl: data.rehearsalParts,
				lastNote: data.lastNote
			},
			data.nextConcert && {
				kind: 'konzert' as const,
				event: data.nextConcert,
				note: undefined,
				piecesLabel: `${t.home.program} · ${t.home.pieces(data.program.length)}`,
				pieces: data.program,
				partsUrl: data.program.length ? `/meine-noten?konzert=${encodeURIComponent(data.nextConcert.id)}` : undefined,
				lastNote: null
			}
		]
			.filter((card) => !!card)
			// On the day of a concert it leads; its last rehearsal is one of the day's stations.
			.sort((a, b) => a.event.daysUntil - b.event.daysUntil || (data.today ? Number(b.kind === 'konzert') - Number(a.kind === 'konzert') : 0))
	);
	const first = $derived(upNext[0]);
	const later = $derived(upNext.slice(1));
	const answerOf = (event: ShownEvent) => data.answers?.[event.id];
	/** Whether a card has the answer: where the member is asked, or answered anyway. */
	const asks = (event: ShownEvent) => !!data.answers && (event.type !== 'konzert' || data.concertAsks || !!answerOf(event));
	const ANSWER_ICONS = { yes: 'check', maybe: 'minus', no: 'x', open: 'bell' } as const;
	/** "Meine Noten · Geige": the button says whose parts it opens. */
	const partsLabel = $derived(data.user?.instrument ? `${t.nav.myParts} · ${instrumentLabel(data.user.instrument)}` : t.nav.myParts);
	/** The dock holds what a member does with the next date: answer it and open their parts. */
	const hasDock = $derived(!!first && (asks(first.event) || !!first.partsUrl));

	// On phones the dock is fixed above the tab bar; toasts and the update notice rise above it
	// instead of covering the answers.
	let dockHeight = $state(0);
	// Once the next date has scrolled away, so does the dock: its answers belong to that date,
	// not to whatever is on screen now.
	let nextCard = $state<HTMLElement>();
	let cardInView = $state(true);
	// The tour's card sits where the dock is: while it's on screen, the dock steps aside.
	const dockShown = $derived(cardInView && !tour.showing);
	$effect(() => {
		if (!nextCard) return;
		const observer = new IntersectionObserver(([entry]) => (cardInView = entry.isIntersecting));
		observer.observe(nextCard);
		return () => observer.disconnect();
	});
	$effect(() => {
		const root = document.documentElement;
		root.style.setProperty('--dock-height', `${dockShown ? dockHeight : 0}px`);
		return () => root.style.removeProperty('--dock-height');
	});

	// "Wie war's?" (#617) waits until this browser has said it wasn't dismissed, so it never flashes up again.
	let dismissedRecall = $state<string | null>();
	$effect(() => {
		dismissedRecall = readLocal(RECALL_KEY) ?? null;
	});
	const recall = $derived(data.recall && dismissedRecall !== undefined && dismissedRecall !== data.recall.album ? data.recall : null);
	function dismissRecall(album: string) {
		dismissedRecall = album;
		writeLocal(RECALL_KEY, album);
	}

	// Every page by group, so the start page doubles as a map of the app. The organisers' work
	// is one entry, "Verwaltung", its groups named underneath (#185); its page leads on from there.
	const all = $derived(data.groups);
	const work = $derived(organiserGroups(all));
	const sections = $derived([
		...all
			.filter((group) => !group.organiser)
			.map((group) => ({ ...group, items: group.items.map((item) => ({ ...item, description: t.home.describe[item.href] })) })),
		...(work.length
			? [
					{
						key: 'arbeit',
						label: t.home.work,
						items: [
							{
								href: ORGANISER_HUB,
								label: t.nav.organise,
								icon: 'shield' as const,
								// In the tab bar on phones, like the other places there (#222).
								primary: true,
								description: work.map((group) => group.label).join(' · ')
							}
						]
					}
				]
			: [])
	]);
	// Everything waiting, as one number; the list is on "Zu erledigen" (#185).
	const todoCount = $derived(
		data.todo
			? [data.todo.reports, data.todo.wishes, data.todo.requests, data.todo.newcomers, data.todo.loans, data.todo.instruments, data.todo.duties, data.todo.website, data.todo.photos, data.todo.greetings, data.todo.attendance, data.todo.polls, data.todo.scans, data.todo.kummerAnswers, data.todo.kummerInbox].reduce((sum, n) => sum + n, 0)
			: 0
	);
</script>

<Title />

<!-- In the bold look, like the orchestra's stories: dark, the logo large and dim behind the greeting (#163). -->
<!-- On the day of a concert the black band is the concert's own, right below. -->
<header class="hero" class:story={data.brand.look === 'bold' && !data.today}>
	{#if data.brand.look === 'bold' && !data.today}
		<img class="watermark" src={data.logo} alt="" />
		<!-- The season moving behind the greeting (#202): snow falling, a bat flying past the pumpkins. -->
		<SeasonMark variant="scene" />
	{/if}
	<h1>{firstName ? t.home.hello(firstName) : t.home.title(data.orchestraName)}</h1>
	<!-- One useful line instead of a greeting alone (#221): what the rehearsals lead up to. -->
	{#if data.nextConcert && !data.today}
		<p class="countdown-line">{t.home.countdown(data.nextConcert.displayTitle, t.concerts.relative(data.nextConcert.daysUntil))}</p>
	{/if}
</header>

{#snippet answers(event: ShownEvent, open: string)}
	{@const answer = answerOf(event)}
	{@const action = `/kalender/${encodeURIComponent(event.id)}?/answer`}
	<!-- An answer given offline and still to be sent (#191) keeps the buttons up, with their line saying so. -->
	{#if answer && !changing.has(event.id) && !pendingAnswers.queue[action]}
		<p class="answered" data-answers={event.id}>
			<span class="answer-mark {answer}"><Icon name={ANSWER_ICONS[answer]} size={14} />{t.signups.status[answer]}</span>
			<button class="link" onclick={() => change(event)} aria-label="{t.signups.change}: {t.signups.question} {event.displayTitle}">{t.signups.change}</button>
		</p>
	{:else}
		<div class="rsvp" data-answers={event.id}>
			<span class="question">{answer ? t.signups.yourAnswer : open}</span>
			<SignupAnswers {action} {answer} label="{t.signups.question} {event.displayTitle}" toastErrors onsaved={(given) => saved(event, given)} />
		</div>
	{/if}
{/snippet}

{#snippet pieces(card: (typeof upNext)[number])}
	{@const info = dateInfoLines((data.info as Record<string, DateInfo>)[card.event.id] ?? {})}
	{#if info.length}
		<!-- When to be there, what to wear and bring (#570): the first thing asked on the day. -->
		<ul class="day-info" aria-label={t.dateInfo.title}>
			{#each info as line (line.key)}<li><strong>{line.label}:</strong> {line.text}</li>{/each}
		</ul>
	{/if}
	{#if card.pieces.length}
		<div class="pieces">
			<span class="pieces-label">{card.piecesLabel}</span>
			<ul class="chips">
				{#each card.pieces.slice(0, CHIPS) as item, i (i)}
					<li>
						{#if item.pieceId}
							<a class="chip" href="/stuecke/{encodeURIComponent(item.pieceId)}">{item.title}</a>
						{:else}
							<span class="chip">{item.title}</span>
						{/if}
					</li>
				{/each}
				{#if card.pieces.length > CHIPS}
					<li><a class="chip more" href={eventUrl(card.event)}>{t.home.morePieces(card.pieces.length - CHIPS)}</a></li>
				{/if}
			</ul>
		</div>
	{/if}
	{#if card.lastNote}
		<!-- What the last rehearsal left to practise (#145), for those who missed it. -->
		<a class="last-note" href={card.lastNote.url}>
			<span class="pieces-label"><Icon name="note" size={14} />{t.rehearsalNotes.home(card.lastNote.date)}</span>
			{#if card.lastNote.practise}<span><strong>{t.rehearsalNotes.practise}:</strong> {card.lastNote.practise}</span>{/if}
			{#if card.lastNote.next}<span><strong>{t.rehearsalNotes.next}:</strong> {card.lastNote.next}</span>{/if}
		</a>
	{/if}
{/snippet}

<!-- Always on the page, so a screen reader hears it change. -->
<p class="sr-only" role="status">{said}</p>

<div class="home">
	<!-- The next date comes first for everyone, organisers too; their open work follows (#220). -->
	<section class="next-date" aria-label={t.home.upNext}>
		{#if first}
			{@const [titleStart, titleEnd] = splitTrailingEmoji(first.event.displayTitle)}
			<article class="ui-card next {first.kind}" bind:this={nextCard}>
				{#if data.today && first.kind === 'konzert'}
					<ConcertDay event={first.event} day={data.today} emblem={data.brand.look === 'bold' ? data.logo : undefined} />
				{:else}
					<a class="event" href={eventUrl(first.event)} data-tour="next">
						<h2 class="when">{dateHeading(first.event)}</h2>
						<span class="what">
							<strong>{titleStart}{#if titleEnd}<span class="keep">{titleEnd}</span>{/if}</strong>
							<span class="countdown">{t.concerts.relative(first.event.daysUntil)}</span>
						</span>
						<span class="where">
							{first.event.date.time || t.concerts.allDay}{#if first.event.location}{' · '}<span title={first.event.location}>{venue(first.event.location)}</span>{/if}{first.note ? ` · ${first.note}` : ''}
						</span>
						<span class="chevron"><Icon name="chevron" size={18} /></span>
					</a>
					{@render pieces(first)}
				{/if}
				{#if hasDock}
					<!-- Read at the top, act at the bottom: on phones this sits above the tab bar. -->
					<!-- Answered, the whole dock wears the answer's colour; "ändern" brings the buttons back. -->
					{@const settled = changing.has(first.event.id) ? undefined : answerOf(first.event)}
					<div class="dock {settled ?? ''}" class:settled={!!settled} class:away={!dockShown} bind:clientHeight={dockHeight}>
						{#if asks(first.event)}{@render answers(first.event, data.today ? t.concertDay.areYouIn : t.home.areYouIn(dayName(first.event)))}{/if}
						{#if first.partsUrl}
							<a class="btn parts" href={first.partsUrl}><Icon name="parts" size={18} />{partsLabel}</a>
						{/if}
					</div>
				{/if}
			</article>
		{:else}
			<div class="ui-card empty">
				<span class="empty-icon"><Icon name="calendar" size={22} /></span>
				<p>{data.calendar === 'ok' ? t.home.noNextConcert : t.home.nextConcertEmpty}</p>
				<div class="empty-actions">
					{#if data.user}<a class="btn" href="/meine-noten"><Icon name="parts" size={18} />{partsLabel}</a>{/if}
					<a class="btn ghost" href="/kalender">{t.home.allDates}</a>
				</div>
			</div>
		{/if}
	</section>

	<!-- Below the next date, not above it: on phones, until the app is on the home screen or the member said no (#279). -->
	<InstallHint name={data.orchestraShortName} logo={data.logo} />

	{#if later.length || todoCount || data.help.length || data.news.pieces.length || data.lookBack || recall || data.remembered || data.buddies}
		<div class="side">
			{#if recall}<AlbumRecall {recall} ondismiss={() => dismissRecall(recall.album)} />{/if}

			{#if data.buddies}<BuddyCard {...data.buddies} />{/if}

			{#if later.length}
				<section aria-labelledby="later-title">
					<h2 class="section-title" id="later-title">{t.home.later}</h2>
					{#each later as card (card.kind)}
						{@const [titleStart, titleEnd] = splitTrailingEmoji(card.event.displayTitle)}
						<article class="ui-card later-card {card.kind}">
							<a class="event" href={eventUrl(card.event)}>
								<span class="date" aria-hidden="true">
									<span class="weekday">{card.event.date.weekday}</span>
									<span class="day">{card.event.date.day}</span>
									<span class="month">{card.event.date.month}</span>
								</span>
								<span class="event-body">
									<strong>{titleStart}{#if titleEnd}<span class="keep">{titleEnd}</span>{/if}</strong>
									<span>{dateHeading(card.event)} · {t.concerts.relative(card.event.daysUntil)}</span>
									<span class="venue">{card.event.date.time || t.concerts.allDay}{#if card.event.location}{' · '}{venue(card.event.location)}{/if}</span>
								</span>
								<span class="chevron"><Icon name="chevron" size={16} /></span>
							</a>
							{@render pieces(card)}
							{#if asks(card.event)}
								<!-- One line, not a second set of buttons: only the next date is answered here. -->
								{@const answer = answerOf(card.event) ?? 'open'}
								<a class="answer-line" href={eventUrl(card.event)}>
									<span class="answer-mark {answer}"><Icon name={ANSWER_ICONS[answer]} size={14} />{t.signups.status[answer]}</span>
									<span class="answer-action">{answer === 'open' ? t.home.answerNow : t.signups.change}</span>
								</a>
							{/if}
						</article>
					{/each}
				</section>
			{/if}

			{#if data.lookBack}
				<!-- Around New Year only: the member's own year (#592). -->
				<a class="year" href="/rueckblick?jahr={data.lookBack}&geschichte">
					{#if data.brand.look === 'bold'}<img src={data.logo} alt="" />{/if}
					<span class="year-body">
						<strong>{t.myYear.title(data.lookBack)}</strong>
						<span>{t.myYear.story.card}</span>
					</span>
					<span class="year-play"><Icon name="play" size={20} /></span>
				</a>
			{/if}

			{#if data.remembered}
				<!-- A concert on this day years ago, from the Chronik (#619); on other days nothing. -->
				<div class="news remembered">
					<a class="summary" href={data.remembered.href}>
						<Icon name="history" size={18} />
						<span class="help-body">
							<span class="help-what">{t.home.onThisDay(data.remembered.years)}: {data.remembered.title}</span>
						</span>
						<span class="chevron"><Icon name="chevron" size={16} /></span>
					</a>
					{#if data.remembered.photos}<a class="more-news" href={data.remembered.photos.href}>{t.album.photos(data.remembered.photos.count)} →</a>{/if}
				</div>
			{/if}

			{#if data.news.pieces.length}
				<!-- Music put in Drive in the last two weeks, the member's own parts first; the rest is on /stuecke?neu. -->
				<section class="news" aria-labelledby="news-title">
					<h2 class="section-title" id="news-title">{t.home.newInArchive}</h2>
					<ul>
						{#each data.news.pieces as piece (piece.id)}
							{@const mine = piece.news.parts.filter((part) => part.mine).map((part) => part.label)}
							<li>
								<a class="summary" href="/stuecke/{piece.id}">
									<Icon name="music" size={18} />
									<span class="help-body">
										<span class="help-what">{piece.title}</span>
										<small>{mine.length && !piece.news.newPiece ? t.home.newForYou(mine.join(', ')) : newsLine(piece.news)} · {addedDay(piece.news.at)}</small>
									</span>
									<span class="chevron"><Icon name="chevron" size={16} /></span>
								</a>
							</li>
						{/each}
					</ul>
					<a class="more-news" href="/stuecke?neu">{t.home.allNew} →</a>
				</section>
			{/if}

			{#if data.help.length}
				<!-- Dienste where help is wanted soon (#196); taking one is on the date's duties page. -->
				<section class="help" aria-labelledby="help-title">
					<h2 class="section-title" id="help-title">{t.duties.helpTitle}</h2>
					<ul>
						{#each data.help as date (date.id)}
							<li>
								<a class="summary" href={date.href}>
									<Icon name="users" size={18} />
									<span class="help-body">
										<span class="help-what">{date.title}</span>
										<small>{[date.day, date.free ? t.duties.helpFree(date.free) : '', date.offered ? t.duties.helpOffered(date.offered) : ''].filter(Boolean).join(' · ')}</small>
									</span>
									<span class="chevron"><Icon name="chevron" size={16} /></span>
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if todoCount}
				<section class="todo" aria-label={t.home.todo.title}>
					<!-- One row: the list itself is on "Zu erledigen" (#185), so it never pushes the next date down. -->
					<a class="summary" href="/zu-erledigen">
						<strong>{todoCount}</strong>
						<span>{t.home.todo.summary(todoCount)}</span>
						<span class="chevron"><Icon name="chevron" size={16} /></span>
					</a>
				</section>
			{/if}
		</div>
	{/if}
</div>

<section class="areas" aria-labelledby="areas-title">
	<h2 class="section-title" id="areas-title">{t.home.quickLinks}</h2>
	<div class="groups">
		{#each sections as group (group.key)}
			<!-- On phones the tab bar already has the primary pages: only the others are listed (#222). -->
			<section class:in-tabbar={group.items.every((item) => item.primary)}>
				<h3 class="ui-label">{group.label}</h3>
				<ul class="ui-list">
					{#each group.items as item (item.href)}
						<li class:in-tabbar={item.primary}>
							<a href={item.href} class="row">
								<span class="row-icon"><Icon name={item.icon} size={18} /></span>
								<span class="row-body">
									<strong>{item.label}</strong>
									{#if item.description}<span>{item.description}</span>{/if}
								</span>
								<span class="chevron"><Icon name="chevron" size={16} /></span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</section>

<style>
	.hero {
		display: grid;
		gap: var(--space-1);
		margin-bottom: var(--space-5);
	}

	/* Always dark, in both schemes; the accent's dark shade stays readable on it (#141). */
	.story {
		position: relative;
		overflow: hidden;
		padding: var(--space-6) var(--space-5);
		border-radius: var(--radius-l);
		background: var(--brand-ink);
		color: #f2eee4;
		/* On the dark page the band would melt into the background without an edge. */
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	.story h1 {
		position: relative;
		color: var(--accent-dark, var(--brand));
		font-size: var(--text-headline);
		line-height: 1;
	}

	.watermark {
		position: absolute;
		top: 50%;
		right: -12%;
		width: min(80%, 440px);
		height: auto;
		aspect-ratio: 1;
		object-fit: contain;
		translate: 0 -50%;
		opacity: 0.2;
		pointer-events: none;
	}

	.countdown-line {
		position: relative;
		color: var(--text-muted);
		font-weight: 600;
	}

	.story .countdown-line {
		color: inherit;
	}

	/* The next date on the left, what follows and open work beside it. */
	.home {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 4fr);
		gap: var(--space-5);
		align-items: start;
		margin-bottom: var(--space-7);
	}

	.home:not(:has(.side)) {
		grid-template-columns: minmax(0, 1fr);
		max-width: 640px;
	}

	.next {
		display: grid;
		gap: var(--space-4);
	}

	.event {
		position: relative;
		display: grid;
		gap: 2px;
		padding-right: var(--space-6);
	}

	/* The date is the heading: it's what a member reads first and remembers. */
	.when {
		font-family: var(--font-display);
		font-size: var(--text-date);
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: 0;
		text-wrap: balance;
	}

	.what {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--space-2);
		margin-top: var(--space-1);
		font-size: var(--text-lg);
	}

	.what strong {
		font-weight: 600;
	}

	.countdown {
		color: var(--accent);
		font-size: var(--text-md);
		font-weight: 650;
	}

	.where {
		color: var(--text-muted);
	}

	/* Part of the title, not one of the lines under it. */
	.keep {
		white-space: nowrap;
	}

	.event > .chevron {
		position: absolute;
		top: 50%;
		right: 0;
		translate: 0 -50%;
	}

	.chevron {
		display: grid;
		flex: none;
		color: var(--text-muted);
		transition:
			transform var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	.event:hover .chevron,
	.row:hover .chevron {
		transform: translateX(2px);
		color: var(--accent);
	}

	.event:hover strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* The concert is the goal: its date carries the accent. */
	.next.konzert .when {
		color: var(--accent);
	}

	.dock {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: 1px solid var(--hairline);
		transition: background var(--fast) var(--ease);
	}

	/* Answered: the band says it in the answer's colour, so it reads without reading. */
	.dock.settled {
		--tone: var(--ok);
		padding: var(--space-3) var(--space-4) var(--space-4);
		border-top: 0;
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--tone) 13%, var(--surface));
	}

	.dock.maybe {
		--tone: var(--warn);
	}

	.dock.no {
		--tone: var(--danger);
	}

	.dock.settled .answered {
		justify-content: space-between;
	}

	.dock.settled .answer-mark {
		gap: var(--space-2);
		padding: 0;
		background: none;
		font-size: var(--text-base);
	}

	.dock.settled .answered .link {
		color: var(--text);
	}

	.parts {
		width: 100%;
		height: 48px;
		font-size: var(--text-md);
	}

	.rsvp {
		display: grid;
		gap: var(--space-2);
	}

	.question {
		font-weight: 600;
	}

	/* Answered: one quiet line in the answer's colour, the buttons one tap away. */
	.answered {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
	}

	.answer-mark {
		--tone: var(--ok);
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: 4px 12px;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--tone) 14%, transparent);
		color: color-mix(in oklab, var(--tone) 80%, var(--text));
		font-weight: 600;
	}

	.answer-mark.maybe {
		--tone: var(--warn);
	}

	.answer-mark.no {
		--tone: var(--danger);
	}

	.answered .link {
		min-height: var(--tap);
		padding: 0 var(--space-1);
		border: 0;
		background: none;
		color: var(--text-muted);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.answered .link:hover {
		color: var(--text);
	}

	.pieces {
		display: grid;
		gap: var(--space-2);
	}

	.pieces-label {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: 32px;
		padding: 0 12px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text);
		font-size: var(--text-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	a.chip:hover {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.chip.more {
		background: none;
		color: var(--text-muted);
	}

	/* A pencilled note from the last rehearsal: a soft tint, no stripe. */
	.day-info {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-md);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}

	/* The way into the year's story: the black band in small (#163). */
	.year {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-4) var(--space-5);
		overflow: hidden;
		border-radius: var(--radius-l);
		background: var(--brand-ink);
		box-shadow: inset 0 0 0 1px var(--hairline);
		color: #f2eee4;
	}

	.year img {
		position: absolute;
		top: 50%;
		right: 8%;
		width: 200px;
		translate: 0 -50%;
		opacity: 0.18;
	}

	.year-body {
		position: relative;
		display: grid;
	}

	.year-body strong {
		color: var(--accent-dark, var(--brand));
		font-family: var(--font-display);
		font-size: var(--text-3xl);
		line-height: 1.1;
	}

	.year-play {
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

	.year:hover .year-play {
		scale: 1.06;
	}

	.last-note {
		display: grid;
		gap: 4px;
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
		font-size: var(--text-md);
		overflow-wrap: anywhere;
		white-space: pre-line;
		transition: background var(--fast) var(--ease);
	}

	.last-note:hover {
		background: color-mix(in oklab, var(--accent) 16%, transparent);
	}

	.last-note .pieces-label {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		white-space: normal;
	}

	.side {
		display: grid;
		gap: var(--space-5);
	}

	/* The condensed face is for the greeting and the date only (DESIGN.md, Two Voices). */
	.section-title {
		margin-bottom: var(--space-3);
		font-size: var(--text-lg);
		font-weight: 650;
	}

	/* A later date's answer as one line; answering happens on its page. */
	.answer-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-height: var(--tap);
	}

	.answer-mark.open {
		--tone: var(--warn);
	}

	.answer-action {
		color: var(--accent);
		font-size: var(--text-md);
		font-weight: 600;
	}

	.answer-line:hover .answer-action {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.later-card {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
	}

	.later-card + .later-card {
		margin-top: var(--space-3);
	}

	.later-card .event {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding-right: 0;
	}

	.later-card .event > .chevron {
		position: static;
		translate: none;
	}

	.date {
		display: grid;
		justify-items: center;
		flex: none;
		width: 56px;
		padding: var(--space-2) 0;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text);
		line-height: 1.1;
	}

	.konzert .date {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.weekday,
	.month {
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.day {
		font-size: var(--text-2xl);
		font-weight: 700;
	}

	.event-body {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}

	.event-body strong {
		font-weight: 600;
	}

	.event-body span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.event-body .keep {
		color: inherit;
		font-size: inherit;
	}

	.venue {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Open work as one row that leads to "Zu erledigen", so it never pushes the next date down. */
	.todo .summary {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		font-weight: 600;
		transition: background var(--fast) var(--ease);
	}

	.todo .summary:hover {
		background: var(--surface-2);
	}

	.help ul,
	.news ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.help .summary,
	.news .summary {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--tap);
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		transition: background var(--fast) var(--ease);
	}

	.help .summary:hover,
	.news .summary:hover {
		background: var(--surface-2);
	}

	.news .summary > :global(svg) {
		flex: none;
		color: var(--accent);
	}

	.more-news {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.help-body {
		display: grid;
		min-width: 0;
	}

	.help-what {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.help small,
	.news small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.help .chevron,
	.news .chevron {
		display: grid;
		margin-left: auto;
		color: var(--text-muted);
	}

	.todo .chevron {
		display: grid;
		margin-left: auto;
		color: var(--text-muted);
	}

	.todo strong {
		display: grid;
		place-items: center;
		min-width: 24px;
		height: 24px;
		padding: 0 6px;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--warn) 16%, transparent);
		color: var(--warn);
		font-size: var(--text-xs);
	}

	.empty {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		color: var(--text-muted);
	}

	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.empty-icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
		gap: var(--space-5) var(--space-4);
		align-items: start;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 56px;
		padding: var(--space-2) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.row:hover {
		background: var(--surface-2);
	}

	.row-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.row-body {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: 1.35;
	}

	.row-body strong {
		font-weight: 600;
	}

	.row-body span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	/* The tab bar or the top bar has these already (#222). */
	.groups .in-tabbar {
		display: none;
	}

	.groups li.in-tabbar + li:not(.in-tabbar) {
		border-top: none;
	}

	@media (max-width: 860px) {
		.home {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	/* Phones: the greeting stays short (#221), the dock sits in thumb reach above the tab bar. */
	@media (max-width: 720px) {
		.hero {
			margin-bottom: var(--space-4);
		}

		.story {
			padding: var(--space-4) var(--space-5);
		}

		.story h1 {
			font-size: var(--text-4xl);
		}

		.watermark {
			width: min(50%, 200px);
		}

		/* On a phone the season's drawing shares the logo's corner: the logo steps back for it. */
		.story:has(:global(.scene)) .watermark {
			opacity: 0.1;
		}

		.next {
			padding: var(--space-5) var(--space-4);
		}

		.dock {
			position: fixed;
			inset: auto 0 calc(var(--tabbar-height) + env(safe-area-inset-bottom)) 0;
			z-index: 9;
			gap: var(--space-2);
			padding: var(--space-3) var(--space-4);
			border-top: 1px solid var(--hairline);
			background: color-mix(in oklab, var(--bg) 94%, transparent);
			backdrop-filter: saturate(1.6) blur(20px);
			-webkit-backdrop-filter: saturate(1.6) blur(20px);
			animation: dock-in 0.32s var(--ease) backwards;
			transition:
				transform 0.24s var(--ease),
				opacity 0.24s var(--ease),
				background 0.24s var(--ease),
				visibility 0s;
		}

		/* Edge to edge above the tab bar: the whole band takes the answer's colour. */
		.dock.settled {
			padding: var(--space-3) var(--space-4);
			border-top: 1px solid color-mix(in oklab, var(--tone) 35%, var(--hairline));
			border-radius: 0;
			background: color-mix(in oklab, var(--tone) 15%, var(--bg));
		}

		.dock.away {
			opacity: 0;
			visibility: hidden;
			transform: translateY(calc(100% + var(--tabbar-height)));
			transition:
				transform 0.24s var(--ease),
				opacity 0.24s var(--ease),
				visibility 0s 0.24s;
		}

		.dock .question {
			font-size: var(--text-md);
		}

		.home {
			gap: var(--space-6);
			margin-bottom: var(--space-6);
		}

		/* A short list without descriptions. */
		.row {
			min-height: 52px;
		}

		.row-body span {
			display: none;
		}
	}

	/* The dock rises in once, as the page arrives. */
	@keyframes dock-in {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		@keyframes dock-in {
			from {
				opacity: 0;
			}
		}
	}
</style>
