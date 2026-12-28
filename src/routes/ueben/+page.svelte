<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import BadgeMedal from '#lib/components/BadgeMedal.svelte';
	import DrillRound from '#lib/components/DrillRound.svelte';
	import DrillSharing from '#lib/components/DrillSharing.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import BadgeShelf from '#lib/components/practice-hub/BadgeShelf.svelte';
	import DailyCard from '#lib/components/practice-hub/DailyCard.svelte';
	import NextRehearsal from '#lib/components/practice-hub/NextRehearsal.svelte';
	import PracticeList from '#lib/components/practice-hub/PracticeList.svelte';
	import DrillCard from '#lib/components/practice-hub/DrillCard.svelte';
	import LockedDrill from '#lib/components/practice-hub/LockedDrill.svelte';
	import HubFold from '#lib/components/practice-hub/HubFold.svelte';
	import HubOffers from '#lib/components/practice-hub/HubOffers.svelte';
	import HubSettings from '#lib/components/practice-hub/HubSettings.svelte';
	import HubRound from '#lib/components/practice-hub/HubRound.svelte';
	import RoundScreen from '#lib/components/practice-hub/RoundScreen.svelte';
	import StandingCard from '#lib/components/practice-hub/StandingCard.svelte';
	import ReachTest from '#lib/components/ReachTest.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { badgesFor, newBadges } from '#lib/practice/drills/badges.ts';
	import { EAR_ORDER, FLUENT_MS, KEY_ORDER, kindOf } from '#lib/practice/drills/decks.ts';
	import { isProfileId, profile, profileFor, useReaches, type ProfileId } from '#lib/practice/drills/instruments.ts';
	import { clefLadder } from '#lib/practice/drills/levels.ts';
	import { makePlacement, nextProbe, placementResult, progress as placementProgress, recordProbe, type Placement, type PlacementResult } from '#lib/practice/drills/placement.ts';
	import { addAnswer, DAILY_GOAL_MINUTES, dayKey, MAX_UNSENT, streak, type DrillData } from '#lib/practice/drills/progress.ts';
	import { knownOf, newlyOpen, progression } from '#lib/practice/drills/progression.ts';
	import { afterTry, canGrow, comfortable, nextTry, noteAt, type Reach, type Side } from '#lib/practice/drills/reach.ts';
	import { RHYTHM_ORDER } from '#lib/practice/drills/rhythm.ts';
	import { dayNumber, record, summary } from '#lib/practice/drills/scheduler.ts';
	import { sharesAny, type Sharing } from '#lib/practice/drills/sharing.ts';
	import { firstLevel, makeMelody, MAX_LEVEL, seeded, type SightLevel } from '#lib/practice/drills/sight.ts';
	import { CLEFS, type Clef } from '#lib/practice/drills/theory.ts';
	import { makeEntry, MAX_ENTRY_LEVEL } from '#lib/practice/drills/together.ts';
	import { DrillStore } from '#lib/practice/hub/drill-store.svelte.ts';
	import { badgeName, drillOrders, keepPractised, PLAYED, placeInto, shownKinds, stageList as stagesOf, treeSeconds, warmupScale as warmupOf, type Kind } from '#lib/practice/hub/hub.ts';
	import { Milestones } from '#lib/practice/hub/milestones.svelte.ts';
	import { randomStart } from '#lib/practice/random-address.ts';
	import { sendDays as postDays, sendTime as postTime } from '#lib/practice/hub/reports.ts';

	let { data } = $props();
	const tx = t.drills;

	/** The member's own instrument, from "Mitglieder", the first one the drills know. */
	const own = $derived(data.instruments.map(profileFor).find((id): id is ProfileId => !!id) ?? 'treble');

	// svelte-ignore state_referenced_locally
	const store = new DrillStore(data.account, !!data.synced);
	const drills = $derived(store.drills);
	const ready = $derived(store.ready);
	const saved = $derived(store.saved);
	const synced = $derived(store.synced);
	const persist = () => store.persist();

	onMount(() => {
		// "2 auf deiner Übeliste" on Meine Noten leads here.
		listOpen = location.hash === '#uebeliste';
		store.begin(keepPractised, () => {
			syncUnlocks();
			syncBadges();
			sendTime();
			sendDays();
		});
		const closing = () => {
			if (document.visibilityState === 'hidden') store.syncNow(true);
		};
		const online = () => store.syncNow();
		document.addEventListener('visibilitychange', closing);
		window.addEventListener('online', online);
		return () => {
			store.stop();
			document.removeEventListener('visibilitychange', closing);
			window.removeEventListener('online', online);
		};
	});

	const instrument = $derived<ProfileId>(isProfileId(drills.settings.instrument) ? drills.settings.instrument : own);
	const prof = $derived(profile(instrument));
	/** The instrument's clefs as they open one after another (#300): bass, then tenor, then treble for a cello. */
	const ladder = $derived(clefLadder(prof, drills.items, drills.opened));
	/** One clef chosen by hand, or (none chosen) all the instrument's open ones. */
	const chosenClef = $derived<Clef | null>(drills.settings.clef && CLEFS.includes(drills.settings.clef) ? drills.settings.clef : null);
	const clefs = $derived<Clef[]>(chosenClef ? [chosenClef] : ladder.filter((step) => step.open).map((step) => step.clef));
	const sound = $derived(drills.settings.sound ?? true);
	/**
	 * The player's own range on the instrument, measured or grown (see reach.ts); none yet: the
	 * comfortable one. Handed to the instrument profiles first, so every drill keeps to it.
	 */
	const reach = $derived.by(() => {
		useReaches(drills.settings.reach);
		return drills.settings.reach?.[instrument];
	});
	const range = $derived<[number, number]>(reach ? [reach.low, reach.high] : comfortable(instrument));
	const reachName = (step: number) => {
		const pitch = noteAt(step);
		return `${tx.noteName(pitch.step, 0)}${pitch.octave}`;
	};

	function setting(change: Partial<DrillData['settings']>) {
		drills.settings = { ...drills.settings, ...change };
		persist();
	}

	const orders = $derived((void reach, drillOrders(clefs, instrument)));

	const day = dayNumber();
	const standing = (order: string[]) => summary(order, drills.items, day, (id) => FLUENT_MS[kindOf(id)]);

	/** Which drills are open (#300): each once what it builds on is known; once open, for good. */
	const cards = $derived(
		progression(
			{
				notes: knownOf(orders.notes, drills.items),
				keys: knownOf(KEY_ORDER, drills.items),
				rhythm: knownOf(RHYTHM_ORDER, drills.items),
				play: knownOf(orders.play, drills.items),
				ear: knownOf(EAR_ORDER, drills.items),
				sightLevel: drills.settings.sight?.[instrument]?.level ?? 1
			},
			[...(drills.unlocked ?? []), ...(data.granted ?? [])],
			() => false
		)
	);

	/** Badges (#300): what this instrument offers, and those reached now kept for good with the day. */
	const badges = $derived((void reach, badgesFor(instrument)));
	function syncBadges() {
		const fresh = newBadges(badges, drills, instrument, streak(drills.days));
		if (!fresh.length) return;
		const today = dayKey();
		drills.badges = { ...drills.badges, ...Object.fromEntries(fresh.map((id) => [id, today])) };
		persist();
	}

	/** Drills just opened are kept open; not those an administrator opened, which they can close again. */
	function syncUnlocks() {
		const fresh = newlyOpen(drills.unlocked ?? [], cards).filter((card) => !(data.granted ?? []).includes(card));
		if (fresh.length) {
			drills.unlocked = [...(drills.unlocked ?? []), ...fresh];
			persist();
		}
	}

	let playing = $state<Kind | null>(null);
	// A round or the overview starts at the top, where the staff is.
	$effect(() => {
		void playing;
		window.scrollTo({ top: 0 });
	});

	/** A clef, drills and badges that opened during the last round or the placement test, to celebrate. */
	const milestones = new Milestones(() => ({
		clefs: ladder.filter((step) => step.open).map((step) => step.clef),
		unlocked: drills.unlocked ?? [],
		cards,
		shown: kinds.map((each) => each.kind),
		badges,
		earned: drills.badges ?? {}
	}));
	const unlocked = $derived(milestones.clef);
	const freshCards = $derived(milestones.cards);
	const freshBadges = $derived(milestones.badges);
	function announce() {
		syncUnlocks();
		syncBadges();
		milestones.announce();
	}
	/** The range test, and the drill to go on to after it ('hub' when started from the settings). */
	let reachTest = $state<Kind | 'hub' | null>(null);
	/** This round's try at a note beyond the range. */
	let tryNote = $state<{ id: string; name: string; side: Side } | null>(null);

	function saveReach(value: Reach) {
		setting({ reach: { ...drills.settings.reach, [instrument]: value } });
	}

	function afterReach(value: Reach | null) {
		saveReach(value ?? { low: comfortable(instrument)[0], high: comfortable(instrument)[1] });
		const then = reachTest;
		reachTest = null;
		if (then && then !== 'hub') start(then);
	}

	function start(kind: Kind) {
		milestones.remember();
		if (PLAYED.includes(kind) && !reach && canGrow(instrument)) {
			reachTest = kind;
			return;
		}
		const found = kind === 'play' && reach ? nextTry(instrument, reach, clefs, drills.items, dayNumber()) : null;
		tryNote = found && { id: found.id, name: reachName(found.step), side: found.side };
		playing = kind;
	}

	const warmupScale = $derived(warmupOf(orders.scale, drills.items));
	function exit() {
		playing = null;
		announce();
		sendTime();
		sendDays();
	}

	/**
	 * `measure` is what counts for fluency: the time to answer, or for a rhythm how far the taps
	 * were off. A rhythm heard first never counts as fluent (see DrillRound), so a fluent one was
	 * tapped at sight and is mastered at once (#370).
	 */
	function onanswer(id: string, correct: boolean, ms: number, measure = ms) {
		drills.items[id] = record(drills.items[id], correct, measure, dayNumber(), FLUENT_MS[kindOf(id)], { atSight: kindOf(id) === 'rhythm' });
		practised(correct, ms, kindOf(id));
	}

	/** The day's practice and the practice tree: every answer, and every melody read at sight. */
	function practised(correct: boolean, ms: number, skill: string) {
		drills.days = addAnswer(drills.days, dayKey(), correct, ms, skill);
		// A clef that opens stays open.
		const opening = clefLadder(prof, drills.items, drills.opened).filter((step) => step.open && !drills.opened.includes(step.clef));
		if (opening.length) drills.opened = [...drills.opened, ...opening.map((step) => step.clef)];
		// Time for the practice tree, kept until sent; a question left open counts a minute at most.
		if (data.practising) drills.unsent = Math.min(MAX_UNSENT, drills.unsent + Math.min(ms, 60_000) / 1000);
		persist();
		syncUnlocks();
		syncBadges();
	}

	/**
	 * The time of the rounds to the member's practice time, so their tree grows with it: when a
	 * round ends and when the page opens (time kept while offline). Only with practice time on.
	 */
	async function sendTime() {
		if (!data.practising) return;
		const { done, counted } = await postTime(drills.unsent);
		if (!done) return;
		drills.unsent = Math.max(0, drills.unsent - done);
		sent += counted;
		persist();
	}

	/**
	 * What the member shares (#300), and the summary sent when a round ends and the page opens.
	 * Set here as it changes, until the next load brings the same back.
	 */
	let sharing = $derived(data.sharing);
	async function sendDays() {
		if (!sharesAny(sharing?.chosen)) return;
		if (!(await postDays(drills.days)) && sharing) sharing = { ...sharing, chosen: null };
	}
	async function share(next: Sharing) {
		const response = await fetch('/api/ueben/teilen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next) });
		if (!response.ok) throw new Error(String(response.status));
		sharing = await response.json();
		await sendDays();
		// The board shows once the member is on it.
		await invalidateAll();
	}

	const todayMinutes = $derived(Math.floor((drills.days[dayKey()]?.ms ?? 0) / 60_000));
	const days = $derived(streak(drills.days));

	// The placement test (#300): offered on first use, to be taken again any time.
	// Raw: the test changes it in place, and the progress bar has its own state.
	let placement = $state.raw<Placement | null>(null);
	let testing = $state(false);
	let testProgress = $state(0);
	let placed = $state<PlacementResult | null>(null);
	const offerPlacement = $derived(ready && !Object.keys(drills.items).length && !drills.settings.placed);

	function startPlacement() {
		milestones.remember();
		placement = makePlacement(prof);
		testProgress = 0;
		placed = null;
		testing = true;
	}

	function finishPlacement() {
		if (!placement) return;
		const result = placementResult(placement, dayNumber());
		placeInto(drills, result, { prof, instrument, orders, day: dayNumber() });
		persist();
		placed = result;
		testing = false;
		placement = null;
		announce();
		sendTime();
		sendDays();
	}

	/** Sent and counted since the page loaded, for the practice tree. */
	let sent = $state(0);
	const treeTime = $derived(treeSeconds(data.treeSeconds, sent, drills.unsent, !!data.practising));

	async function reset() {
		if (!confirm(tx.confirmReset)) return;
		await store.reset();
		syncUnlocks();
	}

	/**
	 * The instrument chosen for the member (their first in the members' list) is said once, with
	 * their other instruments, and changing it is a small option, not the first thing on the page.
	 */
	const others = $derived(
		[...new Set(data.instruments.map(profileFor).filter((id): id is ProfileId => !!id))].filter((id) => id !== instrument)
	);
	const announceInstrument = $derived(ready && !drills.settings.instrument && drills.settings.announced !== instrument);
	/** The fold with the settings; "Instrument ändern" opens it and goes there. */
	let settingsOpen = $state(false);
	async function changeInstrument() {
		settingsOpen = true;
		await tick();
		const fold = document.getElementById('einstellungen');
		// A fold slides open (app.css), and its fields take the focus only once it has.
		await Promise.allSettled(fold?.getAnimations({ subtree: true }).map((slide) => slide.finished) ?? []);
		fold?.scrollIntoView();
		fold?.querySelector('select')?.focus({ preventScroll: true });
	}

	const sightLevel = $derived<SightLevel>(drills.settings.sight?.[instrument] ?? firstLevel());
	const entryLevel = $derived<SightLevel>(drills.settings.entry?.[instrument] ?? firstLevel());
	/** Reading at sight and joining in go by levels instead of cards. */
	const levels = $derived<Partial<Record<Kind, { at: number; of: number }>>>({
		sight: { at: sightLevel.level, of: MAX_LEVEL },
		entry: { at: entryLevel.level, of: MAX_ENTRY_LEVEL }
	});
	const entryPreview = $derived(instrument === 'timpani' ? null : makeEntry(instrument, prof.clefs[0], 3, seeded(4)));
	/** A small melody of the member's level for the card, the same one each visit. */
	const sightPreview = $derived(instrument === 'timpani' ? null : makeMelody(instrument, prof.clefs[0], 1, seeded(3)));
	const kinds = $derived(shownKinds(orders, !!sightPreview));

	/** The daily round as the way in, once it's open: the first thing on the page, with a big start. */
	const featured = $derived(ready && cards.mix.open);
	const stageList = $derived(stagesOf(kinds, cards, featured));
	const openDrills = $derived(stageList.reduce((sum, each) => sum + each.open, 0));
	/** The single drills: folded once the daily round leads through them, the way in until then. A tap overrules it. */
	let drillsOpen = $derived(ready && !featured);
	let listOpen = $state(false);
	let progressOpen = $derived(freshBadges.length > 0);
	/** Stages with nothing open yet: folded, so the page holds what can be done now. */
	const closed = $derived(stageList.filter((each) => each.shown.length && !each.open));
	/** A daily round finished on this visit: the card then offers another, and the programme. */
	let roundDone = $state(false);

	// A round starts at the top of the screen, not where the button that started it was.
	const inRound = $derived(!!((testing && placement) || playing || reachTest));
	$effect(() => {
		if (inRound) window.scrollTo({ top: 0 });
	});
</script>

{#snippet stageTitle({ number, shown, open: openCount }: (typeof stageList)[number])}
	<h2 class="stage-title" class:closed={!openCount}>
		<span class="step">{number + 1}</span>{tx.stages[number]}
		<small>{openCount ? tx.drillCount(openCount) : tx.stageOpen(openCount, shown.length)}</small>
	</h2>
{/snippet}

{#snippet stage({ number, shown, open: openCount }: (typeof stageList)[number])}
	<div class="stage">
		{#if openCount}
			<ul class="kinds">
				{#each shown.filter(({ kind }) => cards[kind].open) as { kind, icon } (kind)}
					{@const stand = standing(orders[kind])}
					<DrillCard
						{kind}
						{icon}
						{stand}
						level={levels[kind]}
						fresh={number > 0 && !stand.seen && !((kind === 'sight' || kind === 'entry') && drills.settings[kind]?.[instrument])}
						clef={clefs[0]}
						melody={kind === 'sight' ? sightPreview : kind === 'entry' ? entryPreview : null}
						{ready}
						onstart={() => start(kind)}
					/>
				{/each}
			</ul>
		{/if}
		{#if openCount < shown.length}
			<ul class="ui-list">
				{#each shown.filter(({ kind }) => !cards[kind].open) as { kind } (kind)}<LockedDrill {kind} card={cards[kind]} />{/each}
			</ul>
		{/if}
	</div>
{/snippet}

<Title title={tx.title} />
<!-- In a round the exercise starts at the top: no page heading or intro above it, which on a phone pushed it down. -->
{#if inRound}
	<h1 class="sr-only">{tx.title}</h1>
{:else}
	<div class="intro"><PageHeader title={tx.title} lead={tx.lead} /></div>
{/if}

{#if inRound}
<RoundScreen>
{#if reachTest}
	<ReachTest
		{instrument}
		start={range}
		onsave={afterReach}
		onskip={() => (reach ? (reachTest = null) : afterReach(null))}
	/>
{:else if testing && placement}
	{@const test = placement}
	<DrillRound
		order={[]}
		clefs={[prof.clefs[0]]}
		{instrument}
		states={drills.items}
		{sound}
		title={tx.placement.title}
		tapOffset={drills.settings.tapOffset}
		settings={drills.settings}
		test={() => nextProbe(test)}
		progress={testProgress}
		onanswer={(id, correct, ms) => {
			recordProbe(test, id, correct, ms);
			testProgress = placementProgress(test);
			practised(correct, ms, kindOf(id));
		}}
		oncalibrate={() => {}}
		onsetting={setting}
		onfinish={finishPlacement}
		onexit={() => {
			testing = false;
			placement = null;
		}}
	/>
{:else if playing}
	<HubRound
		kind={playing}
		{drills}
		{instrument}
		{clefs}
		{sound}
		{orders}
		{cards}
		{warmupScale}
		{tryNote}
		program={data.program}
		ontry={(reached) => {
			if (reach && tryNote) saveReach(afterTry(instrument, reach, tryNote.side, reached, dayNumber()));
		}}
		{onanswer}
		onpractised={practised}
		onsetting={setting}
		onreflection={(reflection) => {
			drills.reflection = reflection;
			persist();
		}}
		ondaily={(done) => {
			if (done) roundDone = true;
			sendDays();
		}}
		onexit={exit}
	/>
{/if}
</RoundScreen>
{:else}
	<div class="hub">
		{#if unlocked}<p class="msg ok unlocked" role="status"><Icon name="sparkle" size={18} />{tx.newClef(tx.clefs[unlocked])}</p>{/if}
		{#if freshBadges.length}
			<section class="ui-card celebrate" role="status">
				<div class="celebrate-medals">
					{#each freshBadges as badge (badge.id)}<BadgeMedal {badge} earned fresh size={64} />{/each}
				</div>
				<p>{tx.badges.earned(freshBadges.map(badgeName))}</p>
			</section>
		{/if}
		{#if freshCards.length}
			<p class="msg ok unlocked" role="status">
				<Icon name="sparkle" size={18} />{tx.newDrills(freshCards.map((card) => tx.kinds[card].title))}
			</p>
		{/if}

		{#if featured}
			<DailyCard minutes={todayMinutes} done={roundDone} program={data.program} onstart={() => start('mix')} />
		{/if}

		<HubOffers
			{announceInstrument}
			{offerPlacement}
			{placed}
			{own}
			{instrument}
			onsetting={setting}
			onchange={changeInstrument}
			onplacement={startPlacement}
			onclose={() => (placed = null)}
		/>

		{#if data.rehearsal}<NextRehearsal rehearsal={data.rehearsal} />{/if}

		<ul class="ui-list" aria-label={tx.more}>
			{#if data.listed.length}
				<HubFold id="uebeliste" icon="list" title={t.practiceList.title} hint={t.practiceList.pieces(data.listed.length)} bind:open={listOpen}>
					<PracticeList pieces={data.listed} />
				</HubFold>
			{/if}
			<HubFold icon="music" title={tx.single} hint={tx.drillCount(openDrills)} bind:open={drillsOpen}>
				<div class="stages">
					{#each stageList.filter((each) => each.shown.length && each.open) as each (each.number)}{@render stageTitle(each)}{@render stage(each)}{/each}
					{#if closed.length}
						<!-- Nothing to do here yet: one line, until the first drill of a stage opens. -->
						<details class="ui-disclosure">
							<summary>{tx.later(closed.reduce((sum, each) => sum + each.shown.length, 0))}</summary>
							<div class="stages">
								{#each closed as each (each.number)}{@render stageTitle(each)}{@render stage(each)}{/each}
							</div>
						</details>
					{/if}
				</div>
			</HubFold>
			{#if data.synced}
				<li>
					<a class="random" href="/ueben/eigene">
						<span class="icon" aria-hidden="true"><Icon name="file" size={18} /></span>
						<span class="text"><strong>{t.ownScores.title}</strong><small>{t.ownScores.teaser}</small></span>
						<Icon name="chevron" size={16} />
					</a>
				</li>
				<li>
					<a class="random" href={randomStart()}>
						<span class="icon" aria-hidden="true"><Icon name="dice" size={18} /></span>
						<span class="text"><strong>{t.randomPiece.start}</strong><small>{t.randomPiece.lead}</small></span>
						<Icon name="chevron" size={16} />
					</a>
				</li>
			{/if}
			<HubFold icon="activity" title={tx.progress} hint={days ? tx.streak(days) : tx.today(todayMinutes, DAILY_GOAL_MINUTES)} bind:open={progressOpen}>
				<StandingCard minutes={todayMinutes} streak={days} practising={data.practising} {treeTime} practisedToday={data.practisedToday} />
				{#if ready}<BadgeShelf {badges} {drills} {instrument} fresh={freshBadges} />{/if}
			</HubFold>
			{#if ready && sharing}
				<HubFold icon="users" title={tx.sharing.title} hint={sharesAny(sharing.chosen) ? tx.sharing.on : tx.sharing.off}>
					<DrillSharing {sharing} board={data.board} onchange={share} />
				</HubFold>
			{/if}
			<HubFold id="einstellungen" icon="sliders" title={tx.settings} hint={tx.instruments[instrument]} bind:open={settingsOpen}>
				<HubSettings
					{instrument}
					{others}
					{prof}
					{clefs}
					{chosenClef}
					{ladder}
					{sound}
					reach={{ low: reachName(range[0]), high: reachName(range[1]), measured: !!reach }}
					onsetting={setting}
					onreach={() => (reachTest = 'hub')}
					onplacement={ready && !offerPlacement ? startPlacement : undefined}
					onreset={ready && Object.keys(drills.items).length ? reset : undefined}
				/>
			</HubFold>
		</ul>

		{#if !saved}<p class="msg info">{data.synced ? tx.unsavedSynced : tx.unsaved}</p>{/if}
		{#if data.synced && synced === false}<p class="hint">{tx.notSynced}</p>{/if}
	</div>
{/if}

<style>
	.hub {
		display: grid;
		gap: var(--space-5);
	}

	.unlocked {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.stage {
		display: grid;
		gap: var(--space-3);
	}

	.stage-title {
		display: flex;
		align-items: center;
		flex: 1;
		gap: var(--space-2);
		font-size: var(--text-lg);
	}

	.stage-title small {
		margin-left: auto;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.step {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--accent);
		color: var(--accent-contrast);
		font-size: var(--text-sm);
	}

	.stage-title.closed .step {
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.kinds {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
		gap: var(--space-3);
		padding: 0;
		list-style: none;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.stages {
		display: grid;
		gap: var(--space-4);
	}

	/* A line of the list that leads elsewhere, like the folds beside it (HubFold). */
	.random {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
		padding: var(--space-2) var(--space-4);
		color: inherit;
	}

	.random .icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-s);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.random .text {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.random strong {
		font-weight: 600;
	}

	.random small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.random > :global(svg) {
		flex: none;
		color: var(--text-muted);
	}

	.celebrate {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		padding: var(--space-4);
		text-align: center;
		font-weight: 600;
	}

	.celebrate-medals {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}

	@media (max-width: 560px) {
		.intro :global(.page-header) {
			margin-bottom: var(--space-3);
		}

		.intro :global(.page-header p) {
			display: none;
		}
	}
</style>
