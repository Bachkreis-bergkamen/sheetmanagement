<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount, tick, type ComponentProps } from 'svelte';
	import { page as app } from '$app/state';
	import { FormState, showError } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { readLocal, writeLocal } from '#lib/local-storage.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { mergedFileName } from '#lib/music/my-parts.ts';
	import { offlineParts } from '#lib/offline/parts.svelte.ts';
	import { concertMode } from '#lib/practice/concert-mode.svelte.ts';
	import type { Stroke } from '#lib/practice/marks.ts';
	import type { PageData } from '../../routes/meine-noten/$types';
	import Icon from './Icon.svelte';
	import InstrumentGlyph from './InstrumentGlyph.svelte';
	import QuickReport from './QuickReport.svelte';
	import RehearsalAsk from './RehearsalAsk.svelte';
	import Segmented from './Segmented.svelte';

	/** One concert on "Meine Noten": its programme with the member's parts, and the merged PDF. */
	let {
		concert,
		label,
		sections = [],
		canMerge,
		practiceList = null,
		showDate = true
	}: {
		concert: PageData['concerts'][number];
		/** What the member plays, e.g. "Geige I & II, Viola"; empty before they picked. */
		label: string;
		/** Each of the member's parts on its own ("Geige I", "Geige II"), to pick per piece. */
		sections?: string[];
		canMerge: boolean;
		/** The pieces on the member's practice list (#603), by id; null without one. */
		practiceList?: string[] | null;
		/** The long date under the title; off where the switcher's card already says it (#504). */
		showDate?: boolean;
	} = $props();

	/** Remembers in this browser whether stand-ins come along. */
	const STAND_INS = 'stand-ins';

	type Piece = (typeof concert.pieces)[number];
	type Match = Piece['matches'][number];
	type Shown = Match['own'][number];
	/** Per instrument: its own parts, or the shared ones when there is no own part. */
	const playable = (match: Match): Shown[] => {
		const ok = (parts: Shown[]) => parts.filter((part) => part.pdf && part.status === 'ok');
		return ok(match.own).length ? ok(match.own) : ok(match.shared);
	};
	const hasPart = (match: Match) => match.own.length > 0 || match.shared.length > 0;
	/** Like hasPart, without the placeholders that only say a part is missing. */
	const hasFile = (match: Match) => [...match.own, ...match.shared].some((part) => part.status !== 'missing');
	/**
	 * Per piece, the parts of every instrument; a part two instruments share only once. With the
	 * stand-ins, also those offered where the member's own part is missing (#548).
	 */
	const filesOf = (withStandIns: boolean) =>
		concert.pieces.flatMap((piece) => {
			const parts = piece.matches
				.flatMap((match) => [...playable(match), ...(withStandIns ? match.standIns.filter((part) => part.pdf) : [])])
				.filter((part, i, all) => all.findIndex((p) => p.id === part.id) === i);
			// The notes on the piece come along into the concert mode, apart from the part's own notes.
			return parts.map((part) => ({ ...part, piece: piece.title, pieceId: piece.pieceId ?? undefined, pieceNotes: piece.notes }));
		});
	const offered = $derived(concert.pieces.some((piece) => piece.matches.some((match) => match.standIns.some((part) => part.pdf))));
	/**
	 * Whether stand-ins go into the PDF and the concert mode. The member's choice, as they may be in a
	 * clef or key they don't read; it holds for every concert on this device.
	 */
	let takeStandIns = $state(false);
	onMount(() => {
		takeStandIns = readLocal(STAND_INS) === 'yes';
	});
	/** What the PDF and the concert mode hold. */
	const files = $derived(filesOf(takeStandIns));
	/** What is kept offline: stand-ins too, so they open in the hall whatever was chosen. */
	const keepable = $derived(filesOf(true));
	/** The pieces that count: not those the member's instruments sit out, by their Besetzung (#506). */
	const counted = $derived(concert.pieces.filter((piece) => !piece.matches.length || !piece.matches.every((match) => !hasPart(match) && match.scored === false)));
	const found = $derived(counted.filter((piece) => piece.matches.some(hasFile)).length);
	const complete = $derived(found === counted.length);
	/** The first piece whose part is missing, for the link from the count. */
	const firstGap = $derived(complete ? -1 : concert.pieces.findIndex((piece) => counted.includes(piece) && !piece.matches.some(hasFile)));
	const several = $derived(concert.pieces.some((piece) => piece.matches.length > 1));

	// The concert mode (#194), opened by a tap so it may go full screen; the member's marks come along.
	let performing = $state<Record<string, Record<number, Stroke[]>> | null>(null);
	let performFailed = $state(false);
	const canPerform = $derived(canMerge && files.length > 0);
	$effect(() => {
		if (canPerform) return concertMode.whenIdle();
	});
	async function perform() {
		performFailed = false;
		performing = {};
		const marks = ownMarks(files.map((file) => file.id));
		if (!(await concertMode.load())) {
			performing = null;
			performFailed = true;
			return;
		}
		const loaded = await marks;
		if (performing) performing = loaded;
	}

	/** Reporting a problem with a part, or a part that's missing, from here (#306); signed in only. */
	const canReport = $derived(!!app.data.user);
	/** A part that's missing: the scan wish, with piece and part already filled in. */
	const wishHref = (pieceId: string, match: { instrument: string; number?: number }) =>
		`/scan-wunsch?${new URLSearchParams({ stueck: pieceId, instrument: match.instrument, ...(match.number ? { nummer: String(match.number) } : {}) })}`;
	let reporting = $state<{ pieceId: string; fileId: string; part: string; piece?: string } | null>(null);

	/** The part played at this concert, of the member's own; "" for all of them. Saved with their answer. */
	// Follows what's saved; a tap changes it at once, before the save comes back.
	let playing = $derived(concert.part?.current ?? '');
	let playingForm = $state<HTMLFormElement>();
	const partSaved = $derived(app.form?.partSaved === concert.id);
	/** Picks piece by piece, shown at once while the save runs. */
	let piecePicks = $state<Record<string, string>>({});
	/** Per-piece picks opened by hand, though still the same as the concert's. */
	let openPicks = $state<Record<string, boolean>>({});
	$effect(() => {
		void concert;
		piecePicks = {};
		openPicks = {};
	});
	async function pickPiece(form: HTMLFormElement | undefined) {
		await tick();
		form?.requestSubmit();
	}
	const pieceForms: Record<string, HTMLFormElement> = {};
	/** On the practice list: what's saved, and at once what a tap changes. */
	let listed = $derived(practiceList ?? []);
	const listing = new FormState();
	const list = (pieceId: string) => {
		let before: string[] = [];
		return listing.submit({
			onStart: () => {
				before = listed;
				listed = before.includes(pieceId) ? before.filter((id) => id !== pieceId) : [...before, pieceId];
			},
			onFailure: (answer) => {
				listed = before;
				showError(String(answer?.listError ?? t.practiceList.failed));
			}
		});
	};
	const toPractise = $derived(new Set(concert.pieces.flatMap((piece) => (piece.pieceId && listed.includes(piece.pieceId) ? [piece.pieceId] : []))).size);
	const partError = $derived(app.form?.partConcert === concert.id ? (app.form?.partError as string | undefined) : undefined);

	/** The pieces whose rarer actions are out: the practice list, "Bitte proben", reporting a problem. */
	let expanded = $state<Record<number, boolean>>({});
	const partsOf = (piece: Piece) => piece.matches.flatMap((match) => [...match.own, ...match.shared, ...match.standIns]).filter((part, i, all) => all.findIndex((p) => p.id === part.id) === i);

	/** The piece "Bitte proben" (#615) is open for. */
	let asking = $state.raw<ComponentProps<typeof RehearsalAsk> | null>(null);

	let progress = $state<string | null>(null);
	let mergeError = $state<string | null>(null);
	/** Parts left out of the last merge, and why, so a broken file can be found and fixed. */
	let skipped = $state<{ piece: string; label: string; reason: string }[]>([]);

	/** The part's pages, or why it couldn't be added. */
	async function loadPart(PDFDocument: typeof import('@cantoo/pdf-lib').PDFDocument, id: string) {
		let response: Response;
		try {
			response = await fetch(`/api/noten/${encodeURIComponent(id)}`);
		} catch {
			return { reason: t.myParts.skipOffline };
		}
		if (!response.ok) {
			const body = await response.text().catch(() => '');
			let message = '';
			try {
				message = JSON.parse(body).message ?? '';
			} catch {
				// Not SvelteKit's JSON error, e.g. a Cloudflare error page: the status says enough.
			}
			if (message) console.error(`Part ${id}: ${message}`);
			return { reason: t.myParts.skipHttp(response.status) };
		}
		try {
			// Some publishers' PDFs are encrypted without a password (copy protection only); the
			// empty password decrypts them, otherwise their pages can't be read (#80).
			return { doc: await PDFDocument.load(await response.arrayBuffer(), { password: '' }) };
		} catch (error) {
			console.error(error);
			return { reason: t.myParts.skipUnreadable };
		}
	}

	// Offline in the rehearsal hall (#62): the parts saved in the service worker's cache, opened
	// from there while there's no connection; off for orchestras that don't use it (#134).
	const supported = $derived(offlineParts.supported);
	const online = $derived(offlineParts.online);
	let saving = $state<string | null>(null);
	let saveFailed = $state(0);
	const savedHere = $derived(keepable.filter((file) => offlineParts.has(file.id)).length);

	$effect(() => offlineParts.start(app.data.features.offline));

	async function saveOffline() {
		saveFailed = await offlineParts.save(
			keepable.map((file) => ({ id: file.id, label: file.label, piece: file.piece, pieceId: file.pieceId, glyph: file.glyph })),
			(done, total) => (saving = t.pwa.saving(done, total))
		);
		saving = null;
	}

	/** Asked first: in a hall without reception the parts would be gone (#511). */
	const removeOffline = () => {
		if (confirm(t.pwa.confirmRemove(savedHere))) offlineParts.remove(keepable.filter((file) => offlineParts.has(file.id)).map((file) => file.id));
	};

	/** Online the usual place (the viewer); offline the kept copy, in the viewer when its page is kept too. */
	const partHref = (part: { id: string; url: string }) => (!online && offlineParts.has(part.id) ? offlineParts.offlineHref(part.id) : part.url);

	/** The practice viewer is a page of the app: it opens in place, not in a new tab or window. */
	const inApp = (href: string) => href.startsWith('/ueben/');

	/** The member's notes in these parts, by file and page; none when they can't be loaded. */
	async function ownMarks(ids: string[]): Promise<Record<string, Record<number, Stroke[]>>> {
		try {
			const response = await fetch(`/api/ueben/notizen?dateien=${ids.map(encodeURIComponent).join(',')}`);
			return response.ok ? await response.json() : {};
		} catch {
			return {};
		}
	}

	/** Merges the parts in the browser: Workers on the free plan have too little CPU time for it. */
	async function merge() {
		if (!label) return;
		mergeError = null;
		skipped = [];
		try {
			progress = t.myParts.merging(0, files.length);
			const [{ PDFDocument }, { drawMarks }] = await Promise.all([import('@cantoo/pdf-lib'), import('#lib/practice/marks-pdf.ts')]);
			const merged = await PDFDocument.create();
			// The member's own notes from the practice viewer go onto their pages; without them, the parts as they are.
			const marks = await ownMarks(files.map((file) => file.id));
			// One broken file shouldn't cost the whole PDF: it's left out and named.
			for (const [i, file] of files.entries()) {
				progress = t.myParts.merging(i + 1, files.length);
				const part = await loadPart(PDFDocument, file.id);
				if (!part.doc) {
					skipped.push({ piece: file.piece, label: file.label, reason: part.reason });
					continue;
				}
				try {
					for (const [index, page] of (await merged.copyPages(part.doc, part.doc.getPageIndices())).entries()) {
						merged.addPage(page);
						await drawMarks(page, marks[file.id]?.[index + 1]);
					}
				} catch (error) {
					console.error(error);
					skipped.push({ piece: file.piece, label: file.label, reason: t.myParts.skipUnreadable });
				}
			}
			if (merged.getPageCount() === 0) {
				mergeError = t.myParts.mergeFailed;
				return;
			}
			const blob = new Blob([(await merged.save()) as BlobPart], { type: 'application/pdf' });
			const link = document.createElement('a');
			link.href = URL.createObjectURL(blob);
			link.download = mergedFileName(concert.title, label);
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
		} catch (error) {
			// Loading the PDF library failed (offline, or an old cached page after a deploy).
			console.error(error);
			mergeError = `${t.myParts.mergeFailed} ${error instanceof Error ? `(${error.message})` : ''}`;
		} finally {
			progress = null;
		}
	}
</script>

{#if performing && concertMode.view}<concertMode.view {files} lastNote={concert.lastNote} marks={performing} onclose={() => (performing = null)} />{/if}

{#snippet partItem(part: Shown, headingId: string, tag?: string, standIn = false, offerHref?: string)}
	<li>
		<!-- A missing part is only a placeholder: nothing to open. -->
		<svelte:element
			this={part.status === 'missing' ? 'span' : 'a'}
			class="part"
			class:problem={part.status !== 'ok'}
			class:missing={part.status === 'missing'}
			class:stand-in={standIn}
			href={part.status === 'missing' ? undefined : partHref(part)}
			target={part.status === 'missing' || inApp(partHref(part)) ? undefined : '_blank'}
			rel={part.status === 'missing' || inApp(partHref(part)) ? undefined : 'noopener noreferrer'}
			aria-describedby={headingId}
		>
			<InstrumentGlyph glyph={part.glyph} size={18} />
			<span>{part.status === 'missing' ? part.label : t.myParts.open(part.label)}</span>
			{#if tag}<span class="tag">{tag}</span>{/if}
			{#if part.status !== 'ok'}<span class="tag warn">{t.piece.partStatus[part.status]}</span>{/if}
			{#each part.notes as note (note)}<span class="tag">{note}</span>{/each}
			{#if offlineParts.has(part.id)}<span class="tag ok">{t.pwa.offlineBadge}</span>{/if}
		</svelte:element>
		{#if offerHref}<span class="hint offer"><a class="link" href={offerHref} aria-label="{t.offers.link}: {part.label}" aria-describedby={headingId}>{t.offers.link}</a></span>{/if}
	</li>
{/snippet}

<section class="concert" id="konzert-{concert.id}">
	<div class="concert-head">
		<!-- The concert's page (programme, rehearsals, sign-up) is one tap away. -->
		<h2><a class="concert-title" href="/kalender/{encodeURIComponent(concert.id)}">{concert.title}<Icon name="chevron" size={18} /></a></h2>
		<!-- The switcher's card already gives the date (#504). -->
		{#if showDate && concert.label}<p class="muted">{concert.label}</p>{/if}
		{#if label && counted.length}
			<!-- How much of the programme has a part: full and green once every piece has one. -->
			<p class="found" class:complete>
				<span class="bar" aria-hidden="true"><span style:width="{(found / counted.length) * 100}%"></span></span>
				{#if complete}<Icon name="check" size={14} />{/if}{t.myParts.summary(found, counted.length)}
				{#if firstGap >= 0}
					<a class="gap-link" href="#stueck-{concert.id}-{firstGap}">{t.myParts.missingLink(counted.length - found)}</a>
				{/if}
				{#if toPractise}<a class="to-practise" href="/ueben#uebeliste">{t.practiceList.count(toPractise)}</a>{/if}
			</p>
		{/if}
	</div>
	{#if concert.part}
		<!-- Geige I & II in the profile, Geige II in this concert: only that part below, in the PDF and on stage. -->
		<form class="playing" method="POST" action="?/part" bind:this={playingForm} use:enhance={() => async ({ update }) => update({ reset: false })}>
			<input type="hidden" name="konzert" value={concert.id} />
			<input type="hidden" name="instrument" value={playing} />
			<span class="playing-label">{t.myParts.playing.label}</span>
			<Segmented
				label={t.myParts.playing.label}
				options={[...concert.part.sections.map((name) => ({ value: name, label: name })), { value: '', label: t.myParts.playing.all }]}
				bind:value={playing}
				onchange={async () => {
					await tick();
					playingForm?.requestSubmit();
				}}
			/>
			{#if partSaved}<span class="muted small" role="status">{app.form?.partAnswered ? t.myParts.playing.saved : t.myParts.playing.savedOwn}</span>{/if}
		</form>
		{#if partError}<p class="msg error" role="alert">{partError}</p>{/if}
	{/if}
	{#if saveFailed}<p class="msg error" role="alert">{t.pwa.failed(saveFailed)}</p>{/if}
	{#if concert.note}<p class="msg info">{concert.note}</p>{/if}
	{#if performFailed}<p class="msg error" role="alert">{t.myParts.concertMode.failed}</p>{/if}
	{#if mergeError}<p class="msg error" role="alert">{mergeError}</p>{/if}
	{#if skipped.length}
		<div class="msg error skipped" role="alert">
			<p>{t.myParts.skipped(skipped.length)}</p>
			<ul>
				{#each skipped as part, i (i)}<li><strong>{part.piece}</strong> – {part.label}: {part.reason}</li>{/each}
			</ul>
		</div>
	{/if}

	{#if !concert.pieces.length}
		<p class="msg info">{t.myParts.noProgram}</p>
	{:else}
		<ol class="pieces">
			{#each concert.pieces as piece, i (i)}
				{@const headingId = `stueck-${concert.id}-${i}-titel`}
				<li class="piece" id="stueck-{concert.id}-{i}" class:none={label && !piece.matches.some((match) => hasPart(match) || match.standIns.length)}>
					<span class="position">{piece.position ?? i + 1}</span>
					<div class="body">
						<div class="about">
							<!-- The Hörbeispiel always follows the piece's name; composers get a line of their own below. -->
							<div class="heading">
								<div class="title">
									<!-- A heading per piece, to jump from piece to piece with a screen reader (#509). -->
									<h3 id={headingId}>
										{#if piece.pieceId}
											<a href="/stuecke/{encodeURIComponent(piece.pieceId)}">{piece.title}</a>
										{:else}{piece.title}{/if}
									</h3>
									{#if piece.recordingCount > 1 && piece.pieceId}
										<a class="listen" href="/stuecke/{encodeURIComponent(piece.pieceId)}#hoerbeispiel" title={t.piece.recordings}>
											<Icon name="headphones" size={14} />{t.piece.recordings}
										</a>
									{:else if piece.recording}
										<a class="listen" href={piece.recording} target="_blank" rel="noopener noreferrer nofollow" title={t.piece.recording}>
											<Icon name="headphones" size={14} />{t.piece.recording}
										</a>
									{/if}
								</div>
								{#if piece.subtitle}<span class="subtitle muted">{piece.subtitle}</span>{/if}
							</div>
							{#if piece.pick && piece.pieceId}
								<!-- Geige I in this piece, Geige II in the next: saved for this concert only. Folded while it's
								     the same as for the whole concert (#507). -->
								{@const pieceId = piece.pieceId}
								{@const value = piecePicks[pieceId] ?? piece.pick.current}
								{#if value !== playing || openPicks[pieceId]}
									<form
										class="piece-part"
										method="POST"
										action="?/piecePart"
										bind:this={pieceForms[pieceId]}
										use:enhance={() => async ({ update }) => update({ reset: false })}
									>
										<input type="hidden" name="konzert" value={piece.pick.concert} />
										<input type="hidden" name="stueck" value={pieceId} />
										<input type="hidden" name="instrument" value={value} />
										<Segmented
											label={t.myParts.playing.inPiece(piece.title)}
											options={[...sections.map((name) => ({ value: name, label: name })), { value: '', label: t.myParts.playing.all }]}
											{value}
											onchange={(next) => {
												piecePicks[pieceId] = next;
												openPicks[pieceId] = true;
												pickPiece(pieceForms[pieceId]);
											}}
										/>
									</form>
								{:else}
									<button type="button" class="link differs" onclick={() => (openPicks[pieceId] = true)}>{t.myParts.playing.differs}</button>
								{/if}
							{/if}
						</div>
						<!-- The parts: under the name on a phone, beside it on a wide screen. -->
						<div class="files">
							{#if !piece.hasMusic}
								<span class="hint">{t.myParts.noMusic}</span>
							{:else}
								{#each piece.matches as match (match.label)}
									<div class="match">
										{#if several || match.assigned}<span class="instrument">{match.label}{#if match.assigned}<span class="tag">{t.partAssignments.assigned}</span>{/if}</span>{/if}
										{#if hasPart(match)}
											<ul class="parts">
												{#each [...match.own.map((p) => ({ ...p, shared: false })), ...match.shared.map((p) => ({ ...p, shared: true }))] as part (part.id)}
													{@render partItem(part, headingId, part.shared ? t.myParts.shared : undefined, false, canReport && piece.pieceId && part.gap ? wishHref(piece.pieceId, part.gap) : undefined)}
												{/each}
											</ul>
										{:else if match.scored === false}
											<!-- The Besetzung has no such instrument: nothing is missing (#506). -->
											<span class="hint">{t.myParts.sitsOut(match.label)}</span>
										{:else}
											<span class="hint" class:warn={match.scored}
												>{#if match.scored}<Icon name="alert" size={14} />{t.myParts.partMissing(match.label)}{:else}{t.myParts.noPart(match.label)}{/if}
												{#if canReport && piece.pieceId}
													<a class="link" href={wishHref(piece.pieceId, match)} aria-label={t.scanWish.partIn(match.label, piece.title)}>{t.offers.link}</a>
												{/if}
											</span>
										{/if}
										{#if match.standIns.length}
											<!-- Another instrument's part that plays this one's voice (#548): offered, not chosen. -->
											<ul class="parts">
												{#each match.standIns as part (part.id)}
													{@render partItem(part, headingId, t.myParts.standIn(instrumentLabel(match.instrument)), true)}
												{/each}
											</ul>
										{/if}
									</div>
								{/each}
							{/if}
						</div>
						<!-- Opening the part is what the page is for: the rest waits behind "Mehr", and only what is set shows by itself. -->
						{#if piece.pieceId && (practiceList || piece.ask || (canReport && partsOf(piece).length))}
							{@const id = piece.pieceId}
							{@const on = listed.includes(id)}
							{@const ask = piece.ask}
							{@const open = !!expanded[i]}
							<div class="practise">
								{#if practiceList && (open || on)}
									<form method="POST" action="?/practiceList" use:enhance={list(id)}>
										<input type="hidden" name="stueck" value={id} />
										{#if !on}<input type="hidden" name="an" value="1" />{/if}
										<button class:on aria-describedby={headingId} title={on ? t.practiceList.remove : undefined}><Icon name={on ? 'check' : 'plus'} size={14} />{on ? t.practiceList.added : t.practiceList.add}</button>
									</form>
								{/if}
								{#if ask && (open || ask.passage !== null)}
									<button type="button" class:on={ask.passage !== null} aria-describedby={headingId} aria-haspopup="dialog" onclick={() => (asking = { piece: { id, title: piece.title }, ask, onclose: () => (asking = null) })}><Icon name={ask.passage === null ? 'plus' : 'check'} size={14} />{ask.passage === null ? t.rehearsalAsks.ask : t.rehearsalAsks.asked(ask.passage)}</button>
								{/if}
								{#if canReport && open}
									<!-- Reporting a problem with a part (#306). -->
									{#each partsOf(piece) as part (part.id)}
										<button type="button" aria-describedby={headingId} onclick={() => (reporting = { pieceId: id, fileId: part.id, part: part.label, piece: piece.title })}><Icon name="flag" size={14} />{t.reports.reportPart(part.label)}</button>
									{/each}
								{/if}
								<button type="button" class="toggle" aria-expanded={open} aria-label={open ? t.myParts.lessFor(piece.title) : t.myParts.moreFor(piece.title)} onclick={() => (expanded[i] = !open)}>{open ? t.myParts.less : t.myParts.actions}<span class="turn" class:open><Icon name="chevron" size={14} /></span></button>
							</div>
						{/if}
						{#if piece.notes.length}
							<!-- Agreed in rehearsal (#125): cuts and repeats right where the part is opened; after it on a
							     phone, so the part stays on the first screen (#504), under the name on a wide screen. -->
							<ul class="piece-notes" aria-label={t.pieceNotes.inMyParts}>
								{#each piece.notes as note, n (n)}
									<li><Icon name="note" size={14} /><span>{note.text}{#if note.section}<span class="muted">{` · ${note.section}`}</span>{/if}</span></li>
								{/each}
							</ul>
						{/if}
					</div>
				</li>
			{/each}
		</ol>
	{/if}

	{#if label && concert.pieces.length}
		<!-- For the whole concert: under the programme on a phone, so the parts come first (#504);
		     beside the title on a wide screen. -->
		<div class="actions">
			{#if canMerge && offered}
				<label class="take">
					<input type="checkbox" bind:checked={takeStandIns} onchange={() => writeLocal(STAND_INS, takeStandIns ? 'yes' : null)} />
					<span>{t.myParts.takeStandIns}<span class="muted">{t.myParts.takeStandInsHint}</span></span>
				</label>
			{/if}
			<div class="merge">
				{#if canPerform}
					<button class="btn secondary" onclick={perform} title={t.myParts.concertMode.hint}><Icon name="eye" size={18} /><span>{t.myParts.concertMode.open}</span></button>
				{/if}
				{#if canMerge}
					<button class="btn secondary" onclick={merge} disabled={!!progress || !files.length} title={t.myParts.mergeHint}>
						<Icon name="file" size={18} /><span>{progress ?? t.myParts.merge}</span>
					</button>
				{:else}
					<span class="muted small">{t.myParts.mergeOff}</span>
				{/if}
				{#if canMerge && supported && keepable.length}
					<button class="btn ghost" onclick={saveOffline} disabled={!!saving || !online} title={t.pwa.hint}>
						<Icon name="download" size={18} /><span>{saving ?? (!savedHere ? t.pwa.save : savedHere < keepable.length ? t.pwa.saveMissing : t.pwa.update)}</span>
					</button>
				{/if}
			</div>
			{#if savedHere}
				<p class="offline-note">
					<Icon name="check" size={14} />{savedHere < keepable.length ? t.pwa.coverage(savedHere, keepable.length) : t.pwa.saved(savedHere)}
					{#if online}<button class="link" onclick={removeOffline}>{t.pwa.remove}</button>{/if}
				</p>
			{/if}
			{#if canMerge && files.length}<p class="actions-hint">{t.myParts.actionsHint}</p>{/if}
		</div>
	{/if}
</section>

{#if asking}<RehearsalAsk {...asking} />{/if}

{#if reporting}
	{#key reporting}
		<QuickReport {...reporting} chooseKind open onclose={() => (reporting = null)} />
	{/key}
{/if}

<style>
	.offline-note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0 var(--space-2);
		margin: 0;
		color: var(--ok);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.offline-note .link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-weight: 400;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.tag.ok {
		background: color-mix(in oklab, var(--ok) 14%, transparent);
		color: var(--ok);
	}

	/* The title and the concert's actions side by side on a wide screen; everything else full width. */
	.concert {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: var(--space-4);
		align-items: start;
		scroll-margin-top: calc(var(--header-height) + var(--space-4));
	}

	.concert > * {
		grid-column: 1 / -1;
	}

	.concert > .concert-head {
		grid-column: 1;
		grid-row: 1;
	}

	.concert > .actions {
		grid-column: 2;
		grid-row: 1;
		align-self: end;
		margin-bottom: var(--space-5);
	}

	.concert-head {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
		margin-bottom: var(--space-5);
	}

	.concert-head h2,
	.concert-head p {
		margin: 0;
	}

	.actions {
		display: grid;
		gap: var(--space-2);
	}

	/* Only where tooltips don't show: on a phone, under the actions. */
	.actions-hint {
		display: none;
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.gap-link,
	.to-practise {
		display: inline-flex;
		align-items: center;
		color: var(--warn);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.to-practise {
		color: var(--accent);
	}

	/* A slim bar, as the capacity on a facts card: the accent while parts are missing, OK once all are there. */
	.found {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin-top: var(--space-1) !important;
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.found .bar {
		display: block;
		flex: none;
		width: 72px;
		height: 6px;
		margin-right: var(--space-1);
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		overflow: hidden;
	}

	.found .bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width 0.25s var(--ease);
	}

	.found.complete {
		color: var(--ok);
	}

	.found.complete .bar span {
		background: var(--ok);
	}

	.concert-title {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		font-family: var(--font-display);
		font-size: var(--text-2xl);
		font-weight: 600;
		transition: color var(--fast) var(--ease);
	}

	.concert-title :global(svg) {
		color: var(--text-muted);
		transition: transform var(--fast) var(--ease);
	}

	.concert-title:hover {
		color: var(--accent);
	}

	.concert-title:hover :global(svg) {
		transform: translateX(2px);
		color: var(--accent);
	}

	/* The two buttons side by side, the count under them. */
	.playing {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-4);
	}

	.piece-part {
		margin: var(--space-2) 0;
	}

	.playing-label {
		font-size: var(--text-sm);
		color: var(--text-muted);
	}

	.merge {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	/* On phones the actions follow the programme: a row of equal tiles, icon over label. */
	@media (max-width: 560px) {
		.concert > .actions {
			grid-column: 1 / -1;
			grid-row: auto;
			margin: var(--space-5) 0 0;
		}

		.offline-note {
			justify-content: flex-start;
		}

		.actions-hint {
			display: block;
		}

		.merge {
			display: grid;
			grid-auto-columns: minmax(0, 1fr);
			grid-auto-flow: column;
			width: 100%;
		}

		.merge .btn {
			flex-direction: column;
			gap: 2px;
			height: auto;
			min-height: 64px;
			padding: var(--space-2) var(--space-1);
			border-radius: var(--radius-control);
			font-size: var(--text-xs);
			line-height: 1.2;
			text-align: center;
			white-space: normal;
			hyphens: auto;
		}
	}

	.msg {
		margin-bottom: var(--space-4);
	}

	.skipped {
		display: grid;
		gap: var(--space-1);
	}

	.skipped ul {
		margin: 0;
		padding-left: var(--space-4);
		font-size: var(--text-sm);
	}

	/* Stand Grey, not the tint: the tint is for what can be tapped (#511, The Folder Tab Rule). */
	.piece-notes {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-m);
		background: var(--surface-2);
		list-style: none;
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.piece-notes li {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		overflow-wrap: anywhere;
	}

	.piece-notes :global(svg) {
		flex: none;
		translate: 0 2px;
		color: var(--accent);
	}

	.piece-notes .muted {
		font-weight: 400;
	}

	/* The programme as one card, a hairline between pieces. */
	.pieces {
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
		overflow: hidden;
	}

	.piece {
		scroll-margin-top: calc(var(--header-height) + var(--space-4));
		display: flex;
		gap: var(--space-3);
		padding: var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	.piece + .piece {
		border-top: 1px solid var(--hairline);
	}

	.piece.none {
		background: color-mix(in oklab, var(--surface-2) 50%, transparent);
	}

	.piece.none .title {
		color: var(--text-muted);
	}

	/* The place in the programme: in the accent's tint where a part waits, grey where none does. */
	.position {
		display: grid;
		place-items: center;
		flex: none;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-xs);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.piece.none .position {
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.body {
		display: grid;
		gap: var(--space-3);
		flex: 1;
		min-width: 0;
	}

	.about,
	.files {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		align-content: start;
	}

	/* Wide screens: the name and notes on the left, the part to open on the right of the same row. */
	@media (min-width: 720px) {
		.body {
			grid-template-columns: minmax(0, 1fr) auto;
			column-gap: var(--space-5);
		}

		.body > .files {
			grid-column: 2;
			grid-row: 1 / span 3;
		}

		.body > .practise,
		.body > .piece-notes {
			grid-column: 1;
		}

		.files {
			justify-items: end;
			max-width: 360px;
		}

		.files .parts,
		.files .parts li {
			justify-content: flex-end;
		}
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		font-weight: 600;
	}

	.heading {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.subtitle {
		font-size: var(--text-md);
	}

	.title h3 {
		margin: 0;
		font: inherit;
	}

	/* The per-piece part pick, folded while it's the same as the concert's (#507). */
	.differs {
		justify-self: start;
		min-height: 32px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	/* Quiet until pressed: it stands at every piece. */
	.practise {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-4);
	}

	.practise button {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 28px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;
	}

	/* A phone: the name, then everything to tap in one row, then the notes (#624). */
	@media (max-width: 719.98px) {
		.body {
			display: flex;
			flex-wrap: wrap;
			align-items: end;
			gap: var(--space-2);
		}

		.about,
		.piece-notes {
			flex: 1 0 100%;
		}

		.files {
			flex: 0 1 auto;
		}

		.practise {
			gap: 0 var(--space-1);
		}

		.practise button,
		.practise button.on {
			position: relative;
			min-width: var(--tap);
			min-height: var(--tap);
			justify-content: center;
			padding: 0 var(--space-2);
		}
	}

	.turn {
		display: grid;
		rotate: 90deg;
		transition: rotate var(--fast) var(--ease);
	}

	.turn.open {
		rotate: -90deg;
	}

	.practise button:hover {
		color: var(--accent);
	}

	.practise button.on {
		padding: 0 var(--space-3);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.title a:hover {
		color: var(--accent);
	}

	.title .listen {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--accent);
		font-size: var(--text-xs);
	}

	.match {
		display: grid;
		gap: var(--space-1);
	}

	.instrument {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.instrument .tag {
		margin-left: var(--space-1);
		background: var(--accent-soft);
		color: var(--accent);
		letter-spacing: 0;
		text-transform: none;
	}

	.parts li {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		flex-wrap: wrap;
	}

	@media (pointer: coarse) {
		.part {
			min-height: var(--tap);
		}

		/* Text actions reach 44px on touch (#509). */
		.hint .link,
		.offline-note .link,
		.practise button {
			min-height: var(--tap);
		}

		.differs,
		.to-practise,
		.gap-link {
			min-height: var(--tap);
			padding: 0 var(--space-2);
		}

		.hint .link {
			display: inline-flex;
			align-items: center;
		}
	}

	.offer {
		margin-inline-start: var(--space-2);
	}

	.hint .link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.parts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.part {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-height: 38px;
		padding: 6px var(--space-3);
		border: 1px solid transparent;
		border-radius: var(--radius-control);
		background: var(--accent);
		color: var(--accent-contrast);
		font-size: var(--text-md);
		font-weight: 600;
		transition:
			filter var(--fast) var(--ease),
			transform var(--fast) var(--ease);
	}

	/* Opening the part is what the page is for (#504): the one solid fill in each row. */
	a.part .tag {
		background: color-mix(in oklab, var(--accent-contrast) 88%, transparent);
		color: var(--accent);
	}

	a.part .tag.ok {
		color: var(--ok);
	}

	a.part:active {
		transform: scale(0.97);
	}

	.part.missing {
		cursor: default;
	}

	a.part:hover {
		filter: brightness(1.06);
	}

	.part.problem {
		border: 1px dashed var(--border);
		background: none;
		color: var(--text-muted);
	}

	/* Offered where the own part is missing (#548): outlined, so it doesn't pass for the member's own. */
	a.part.stand-in {
		border-color: var(--accent);
		background: none;
		color: var(--accent);
	}

	a.part.stand-in .tag:not(.ok) {
		background: var(--accent-soft);
	}

	/* Whether stand-ins come along, above the buttons it is for. */
	.take {
		display: flex;
		align-items: start;
		gap: var(--space-2);
		max-width: 360px;
		font-size: var(--text-sm);
		cursor: pointer;
	}

	.take .muted {
		display: block;
		font-size: var(--text-xs);
	}

	.tag {
		padding: 0 6px;
		border-radius: var(--radius-xs);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 600;
	}

	.tag.warn,
	.hint.warn {
		color: var(--warn);
	}

	.hint {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.muted {
		color: var(--text-muted);
		font-weight: 400;
	}

	.small {
		font-size: var(--text-xs);
	}
</style>
