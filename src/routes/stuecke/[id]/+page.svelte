<script lang="ts">
	import { splitList } from '#lib/repertoire/lists.ts';
	import { manyComposers, shortComposers } from '#lib/repertoire/contents.ts';
	import { enhance } from '$app/forms';
	import { offlineParts, type OfflinePart } from '#lib/offline/parts.svelte.ts';
	import { concertMode } from '#lib/practice/concert-mode.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import ConcertRow from '#lib/components/ConcertRow.svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import EventRow from '#lib/components/EventRow.svelte';
	import OrchestraSeating from '#lib/components/OrchestraSeating.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import YoutubePlayer from '#lib/components/YoutubePlayer.svelte';
	import RecordingCard from '#lib/components/RecordingCard.svelte';
	import InstrumentGlyph from '#lib/components/InstrumentGlyph.svelte';
	import { partGlyph } from '#lib/music/instrument-glyph.ts';
	import ProblemReports from '#lib/components/ProblemReports.svelte';
	import PieceArt from '#lib/components/PieceArt.svelte';
	import PieceFolder from '#lib/components/PieceFolder.svelte';
	import PieceNotes from '#lib/components/PieceNotes.svelte';
	import PartAssignments from '#lib/components/PartAssignments.svelte';
	import ScanList from '#lib/components/ScanList.svelte';
	import Title from '#lib/components/Title.svelte';
	import FactsText from '#lib/components/FactsText.svelte';

	let { data, form } = $props();
	const piece = $derived(data.piece);
	type Part = (typeof data.piece.parts)[number];

	const GROUP_ORDER = [
		'featured',
		'holz',
		'blech',
		'schlagwerk',
		'tasten',
		'gesang',
		'sonstige',
		'streicher',
		'other'
	] as const;
	type GroupKey = (typeof GROUP_ORDER)[number];

	const groupOf = (part: Part): GroupKey => {
		if (part.kind === 'partitur' || part.kind === 'solo') return 'featured';
		if (part.kind === 'audio' || part.kind === 'sonstiges' || !part.family || part.family === 'partitur') return 'other';
		return part.family;
	};

	// A symphony may have sections: what is played, single movements, the complete work.
	// The chosen tab belongs to one piece, so another piece opens on its own first section.
	let chosen = $state<{ piece: string; key: string } | null>(null);
	const sections = $derived(piece.sections);
	const current = $derived(
		sections.find((section) => chosen?.piece === piece.id && section.key === chosen.key) ?? sections[0]
	);
	const shown = $derived(current ? piece.parts.filter((part) => part.section === current.key) : piece.parts);

	const groups = $derived(
		GROUP_ORDER.map((key) => ({ key, parts: shown.filter((part) => groupOf(part) === key) })).filter(
			(group) => group.parts.length > 0
		)
	);

	// The piece's facts in one card under the title, each with its icon; the note reads as a line of its own.
	const FACT_ICONS: Record<Exclude<keyof typeof t.piece.info, 'notes'>, IconName> = {
		duration: 'clock',
		publisher: 'book',
		arranger: 'user',
		genre: 'tag',
		difficulty: 'gauge',
		reviewedAt: 'check'
	};
	const info = $derived(
		(Object.keys(t.piece.info) as (keyof typeof t.piece.info)[])
			.filter((key) => key !== 'notes')
			.map((key) => ({ key, label: t.piece.info[key], value: piece.info[key], icon: FACT_ICONS[key as keyof typeof FACT_ICONS] }))
			.filter((item) => item.value)
	);

	// Reporting a single part opens the form with that part chosen.
	// Reported as missing but not confirmed yet: shown greyed out, there's no file.
	const reportedMissing = $derived(data.reports.open.filter((report) => report.kind === 'missing' && report.part && !report.fileId));
	let reporting = $state(false);
	let reportFile = $state('');
	const canReport = $derived(data.reports.state === 'ready');
	// A part someone reported gets a quiet word beside its name, nothing louder.
	const reported = $derived(new Map(data.reports.open.filter((report) => report.fileId).map((report) => [report.fileId, report])));
	// Reports about the whole piece or its Hörbeispiel: one muted line under the parts.
	const pieceReports = $derived(data.reports.open.filter((report) => !report.fileId && !(report.kind === 'missing' && report.part)));
	const reportPart = (id: string) => {
		reportFile = id;
		reporting = true;
	};

	/** The piece's few actions as tiles under the title, like on a contact card. */
	const tiles = $derived(
		[
			piece.folderUrl && { href: piece.folderUrl, icon: 'folder' as const, label: t.piece.folder, external: true },
			// The Hörbeispiele (links and audio files) play in their card beside the parts; the tile leads there.
			(piece.recordings.length > 0 || piece.audio.length > 0) && {
				href: '#hoerbeispiel',
				icon: 'headphones' as const,
				label: piece.recordings.length + piece.audio.length > 1 ? t.piece.recordings : t.piece.recording,
				external: false
			},
			data.canEdit && { href: `/stuecke/${encodeURIComponent(piece.id)}/bearbeiten`, icon: 'edit' as const, label: t.piece.editShort, external: false },
			data.canPrintSet && { href: `/stuecke/${encodeURIComponent(piece.id)}/stimmensatz`, icon: 'print' as const, label: t.partSet.link, external: false }
		].filter((tile) => !!tile)
	);

	// A medley's composers: the first two and "und mehr", which opens the rest.
	let allComposers = $state<string | null>(null);
	const composers = $derived.by(() => {
		const short = shortComposers(piece.composer);
		return allComposers === piece.id ? { names: splitList(piece.composer), more: 0, total: short.names.length + short.more } : { ...short, total: short.names.length + short.more };
	});

	// A portrait that doesn't load (Wikimedia unreachable) gives way to the drawing.
	let portraitFailed = $state<string | null>(null);
	const portrait = $derived(portraitFailed === piece.id ? null : data.banner.portrait);
	// The same for a film's logo or icon (#312).
	let filmFailed = $state<string | null>(null);
	const film = $derived(filmFailed === piece.id ? null : data.banner.film);
	/**
	 * How a logo sits on the banner, measured once it's loaded: a dark wordmark turned light
	 * ("dark"), a light one as it is ("light"); one on a plain background of its own has the
	 * background blended away, so only its letters show ("on-dark", "on-light" turned around);
	 * a photo (a musical's production) fades in like a composer's portrait ("photo").
	 */
	let logoLook = $state<'dark' | 'light' | 'on-dark' | 'on-light' | 'photo' | null>(null);
	/** Measures the logo when it has loaded, also when it was already there before the page woke up. */
	function measured(img: HTMLImageElement) {
		const run = () => measureLogo(img);
		if (img.complete && img.naturalWidth) run();
		img.addEventListener('load', run);
		return { destroy: () => img.removeEventListener('load', run) };
	}
	function measureLogo(img: HTMLImageElement) {
		try {
			const size = 48;
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			const context = canvas.getContext('2d', { willReadFrequently: true });
			if (!context) return;
			context.drawImage(img, 0, 0, size, size);
			const { data: pixels } = context.getImageData(0, 0, size, size);
			const at = (x: number, y: number) => (y * size + x) * 4;
			const luma = (i: number) => (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
			// The edge all round: transparent somewhere is a plain logo; opaque and of one shade a background.
			const edge: number[] = [];
			for (let n = 0; n < size; n++) edge.push(at(n, 0), at(n, size - 1), at(0, n), at(size - 1, n));
			if (edge.every((i) => pixels[i + 3] > 200)) {
				const shades = edge.map(luma);
				const mean = shades.reduce((sum, value) => sum + value, 0) / shades.length;
				const plain = shades.filter((value) => Math.abs(value - mean) < 0.12).length / shades.length > 0.85;
				logoLook = !plain ? 'photo' : mean < 0.5 ? 'on-dark' : 'on-light';
				return;
			}
			let light = 0;
			let count = 0;
			for (let i = 0; i < pixels.length; i += 4) {
				if (pixels[i + 3] < 128) continue;
				light += luma(i);
				count++;
			}
			logoLook = count && light / count < 0.45 ? 'dark' : 'light';
		} catch {
			logoLook = 'light';
		}
	}

	// The member's own parts (#216): one tap from the top, and marked in the list.
	const mine = $derived(data.mine.filter((part) => part.status !== 'missing'));
	const mineIds = $derived(new Set(data.mine.map((part) => part.id)));

	const gaps = $derived(
		piece.parts.filter((part) => part.status !== 'ok' && part.kind !== 'sonstiges' && part.kind !== 'audio').length
	);

	// Any part kept on this device (#62), one at a time, opened in the app's viewer without a connection.
	$effect(() => offlineParts.start(data.features.offline));
	const canKeep = (part: Part) =>
		offlineParts.supported && data.auth === 'on' && part.mimeType === 'application/pdf' && part.status !== 'missing';
	let keeping = $state<string | null>(null);
	let keepFailed = $state(false);
	async function toggleKeep(part: Part) {
		keeping = part.id;
		keepFailed = false;
		if (offlineParts.has(part.id)) await offlineParts.remove([part.id]);
		else keepFailed = (await offlineParts.save([{ id: part.id, label: part.label, piece: piece.title, pieceId: piece.id, glyph: partGlyph(part) }])) > 0;
		keeping = null;
	}
	let viewing = $state<OfflinePart | null>(null);
	/** Offline, a saved part opens in the app's viewer: Drive and the practice page need a connection. */
	async function openKept(event: MouseEvent, part: { id: string; label: string }) {
		if (offlineParts.online || !offlineParts.has(part.id)) return;
		event.preventDefault();
		viewing = { id: part.id, label: part.label, piece: piece.title };
		// Without the viewer, the kept copy still opens on its own.
		if (!(await concertMode.load())) location.assign(offlineParts.offlineHref(part.id));
	}
</script>

{#if viewing && concertMode.view}<concertMode.view files={[viewing]} marks={{}} onclose={() => (viewing = null)} />{/if}

<Title title={piece.title} />

<Crumbs items={[{ href: '/stuecke', label: t.pieces.title }]} />

<!-- One card: the banner in the orchestra's colour with the composer's portrait (or a drawing for
     the genre), the facts underneath. -->
<div class="piece-card">
<header class="hero">
	{#if film}
		<img
			class="film {film.kind} {film.kind === 'logo' ? (logoLook ?? 'measuring') : ''}"
			src={film.src}
			alt={film.band ? t.piece.bandPicture(film.name) : film.musical ? t.piece.musicalPicture(film.name) : t.piece.filmPicture(film.name)}
			use:measured
			onerror={() => (filmFailed = piece.id)}
		/>
		<a class="credit" href={film.source} target="_blank" rel="noopener noreferrer">{film.kind === 'icon' ? t.piece.iconCredit : t.piece.portraitCredit}</a>
	{:else if portrait}
		<img class="portrait" src={portrait.src} alt={t.piece.portrait(portrait.name)} onerror={() => (portraitFailed = piece.id)} />
		<a class="credit" href={portrait.source} target="_blank" rel="noopener noreferrer">{t.piece.portraitCredit}</a>
	{:else}
		<div class="art"><PieceArt art={data.banner.art} /></div>
	{/if}
	<div class="hero-text">
		{#if piece.composer || piece.catalogue}
			<p class="eyebrow">
				<!-- Each composer of a list links to all of their works. -->
				{#each composers.names as name, i (name)}{#if i}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}
				{#if composers.more}<button class="more-composers" type="button" title={t.piece.allComposers(composers.total)} onclick={() => (allComposers = piece.id)}>{t.pieces.moreComposers}</button>{/if}
				{#if piece.composer && piece.catalogue}·{/if}
				{piece.catalogue ?? ''}
			</p>
		{/if}
		<h1>{piece.title}</h1>
		<div class="facts">
			<span>{piece.status === 'none' ? t.pieces.status.none : t.pieces.parts(piece.partCount)}</span>
			{#each piece.programs as program (program)}<span class="pill"><Icon name="music" size={14} />{program}</span>{/each}
			{#if piece.category}<span class="pill">{piece.category}</span>{/if}
		</div>
	</div>
</header>

{#if info.length || piece.contents.length}
	<dl class="details" aria-label={t.piece.details}>
		{#each info as item (item.key)}
			<!-- The icon belongs to the label, so the list keeps only labels and values (for screen readers). -->
			<div class="detail">
				<dt><span class="detail-icon" aria-hidden="true"><Icon name={item.icon} size={18} /></span>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
		{#if piece.contents.length}
			<!-- A medley's songs as one flowing line across the card; each composer links to all of their works. -->
			<div class="detail songs">
				<dt>
					<span class="detail-icon" aria-hidden="true"><Icon name="music" size={18} /></span>{t.piece.contents}
					<span class="count">{t.piece.contentsCount(piece.contents.length)}</span>
				</dt>
				<dd>
					<ol>
						{#each piece.contents as song, i (i)}
							<li>
								<!-- A no-break space: the composer stays with the title's last word. -->
								{song.title}{#if song.composer}&nbsp;<span class="song-by">{#each splitList(song.composer) as name, j (name)}{#if j}{', '}{/if}<a href="/stuecke?komponist={encodeURIComponent(name)}" title={t.piece.allBy(name)}>{name}</a>{/each}</span>{/if}
							</li>
						{/each}
					</ol>
				</dd>
			</div>
		{/if}
	</dl>
{/if}
{#if mine.length || tiles.length || canReport || data.again}
	<!-- The card's foot: the member's own parts first, as the one strong action; the piece's
	     few tools after them, quiet and small, so they never compete with the part. -->
	<div class="card-actions">
		{#each mine as part (part.id)}
			{@const external = !part.url.startsWith('/')}
			<a
				class="btn"
				class:secondary={part.shared}
				href={part.url}
				target={external ? '_blank' : undefined}
				rel={external ? 'noopener noreferrer' : undefined}
				onclick={(event) => openKept(event, part)}
			>
				<Icon name="parts" size={18} />{part.shared ? t.piece.alsoPart(part.label) : t.piece.yourPart(part.label)}
			</a>
		{/each}
		<div class="tools-row">
			{#each tiles as tile (tile.icon)}
				<a
					class="btn ghost small"
					href={tile.href}
					target={tile.external ? '_blank' : undefined}
					rel={tile.external ? 'noopener noreferrer nofollow' : undefined}
				>
					<Icon name={tile.icon} size={16} />{tile.label}
				</a>
			{/each}
			{#if canReport}
				<button class="btn ghost small" class:active={reporting} aria-expanded={reporting} onclick={() => (reporting = !reporting)}>
					<Icon name="flag" size={16} />{t.piece.reportShort}
				</button>
			{/if}
			{#if data.again}
				<form method="POST" action="?/again" use:enhance={() => async ({ update }) => update({ reset: false })}>
					<button class="btn ghost small again" class:mine={data.again.mine} aria-pressed={data.again.mine} title={t.piece.againHint}>
						<Icon name="heart" size={16} />{data.again.mine ? t.piece.againMine : t.piece.again}
						{#if data.again.votes}<span class="votes">{t.wishes.votes(data.again.votes)}</span>{/if}
					</button>
				</form>
			{/if}
		</div>
	</div>
{/if}
</div>


{#if piece.facts.paragraphs.length}
	<!-- Background (#411): where it comes from, stories to tell; what the Moderation and the Programmheft print. -->
	<section class="background" aria-labelledby="facts-title">
		<h2 class="ui-label" id="facts-title">{t.facts.title}</h2>
		<FactsText facts={piece.facts} />
	</section>
{:else if data.canEdit}
	<p class="background-add"><a class="btn ghost small" href="/stuecke/{encodeURIComponent(piece.id)}/bearbeiten#facts"><Icon name="book" size={16} />{t.facts.add}</a></p>
{/if}

{#if piece.info.notes || data.saved || gaps > 0 || form?.againError || data.again?.planned}
<div class="notices">
	{#if piece.info.notes}
		<p class="piece-note"><span class="sr-only">{t.piece.info.notes}: </span>{piece.info.notes}</p>
	{/if}
	{#if data.saved}
		<p class="msg ok" role="status">
			<Icon name="check" size={16} />{t.piece.saved}
			{#if data.renamedIn}{t.pieceEditor.renamed(data.renamedIn)}{/if}
		</p>
	{/if}
	{#if form?.againError}<p class="msg error" role="alert">{form.againError}</p>{/if}
	{#if data.again?.planned}<p class="planned"><Icon name="check" size={14} />{t.piece.againPlanned}</p>{/if}
	{#if gaps > 0}
		<p class="gaps"><Icon name="alert" size={16} />{t.piece.missingSummary(gaps)}</p>
	{/if}
</div>
{/if}

<!-- Below the card: what one does on the left (the parts, the rehearsal notes), what one may
     want to know beside it (where it's played next, where it was), and the organisers' tools
     last. On a phone one column in that order. -->
<div class="piece-body">
<div class="main">
{#if piece.status === 'none'}
	<p class="placeholder">{t.piece.noMusic}</p>
{/if}

{#each data.loans as loan, i (i)}
	<!-- Rented music: whose it is and when it goes back, before anyone writes in it. -->
	<div class="loan {loan.state}" role="note">
		<Icon name={loan.state === 'overdue' ? 'alert' : 'loan'} size={18} />
		<p>
			<strong>{t.loans.onPiece}</strong>
			{[loan.from && t.loans.from(loan.from), loan.dueAt && t.loans.dueAt(loan.dueAt)].filter(Boolean).join(', ')}
			{#if loan.days !== undefined && loan.state !== 'open'}· {t.loans.due(loan.days)}{/if}
			<span class="loan-hint">{t.loans.onPieceHint}</span>
		</p>
		{#if data.canManageLoans}<a href="/leihmaterial">{t.loans.manage}</a>{/if}
	</div>
{/each}

<ProblemReports
	reports={data.reports.open}
	status={data.reports.state}
	canClose={data.reports.canClose}
	kinds={data.reports.kinds}
	recording={data.reports.recording}
	parts={piece.parts.filter((part) => part.status !== 'missing').map(({ id, label }) => ({ id, label }))}
	instruments={data.reports.instruments}
	common={data.reports.common}
	present={data.reports.present}
	result={form}
	trigger={false}
	bind:open={reporting}
	bind:fileId={reportFile}
/>

{#if sections.length > 1 && current}
	<div class="sections" role="tablist" aria-label={t.piece.sections}>
		{#each sections as section (section.key)}
			<button
				role="tab"
				class="section-tab"
				class:active={section.key === current.key}
				class:complete={section.kind === 'complete'}
				aria-selected={section.key === current.key}
				onclick={() => (chosen = { piece: piece.id, key: section.key })}
			>
				<span>{section.label}</span>
				{#if section.kind === 'played'}<span class="badge">{t.piece.playedBadge}</span>{/if}
				<span class="count">{section.partCount}</span>
			</button>
		{/each}
	</div>
	{#if t.piece.sectionHint[current.kind] || current.key}
		<p class="section-hint">
			{t.piece.sectionHint[current.kind]}
			{#if current.key}
				<a href={current.folderUrl} target="_blank" rel="noopener noreferrer">
					<Icon name="folder" size={14} />{t.piece.sectionFolder}
				</a>
			{/if}
		</p>
	{/if}
{/if}

{#if keepFailed}<p class="msg error" role="alert">{t.pwa.failed(1)}</p>{/if}

{#if groups.length}
<!-- All parts in one card, the families as quiet heads inside it, so the eye reads one list. -->
<section class="block" aria-labelledby="parts-title">
	<h2 class="ui-label" id="parts-title">{t.piece.partsTitle}</h2>
	<div class="parts-card">
	{#each groups as group (`${current?.key}:${group.key}`)}
		<h3 class="group-head">{t.piece.groups[group.key]}</h3>
		<ul class="parts">
			{#each group.parts as part (part.id)}
				{@const flagged = reported.get(part.id)}
				<li class:own={mineIds.has(part.id)}>
					<!-- A missing part is only a placeholder: nothing to open, so it isn't a link (and has no click handler). -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<svelte:element
						this={part.status === 'missing' ? 'div' : 'a'}
						class="part"
						class:with-flag={canReport && part.status !== 'missing'}
						class:with-keep={canKeep(part)}
						class:missing={part.status === 'missing'}
						href={part.status === 'missing' ? undefined : part.url}
						target={part.status === 'missing' || part.url.startsWith('/ueben/') ? undefined : '_blank'}
						rel={part.status === 'missing' || part.url.startsWith('/ueben/') ? undefined : 'noopener noreferrer'}
						title={part.fileName}
						onclick={part.status === 'missing' ? undefined : (event: MouseEvent) => openKept(event, part)}
					>
						<span class="icon">
							{#if part.kind === 'audio'}<Icon name="headphones" size={16} />{:else}<InstrumentGlyph glyph={partGlyph(part)} size={20} />{/if}
						</span>
						<span class="label">
							<span class="name">{part.label}</span>
							<!-- Everything about the part on a quiet line of its own, so a narrow row keeps the name whole. -->
							{#if mineIds.has(part.id) || offlineParts.has(part.id) || part.status !== 'ok' || flagged || part.notes.length || (part.subfolder && sections.length < 2)}
								<span class="notes">
									{#if mineIds.has(part.id)}<span class="yours">{t.piece.yours}</span>{/if}
									{#if offlineParts.has(part.id)}<span class="yours kept">{t.pwa.offlineBadge}</span>{/if}
									{#if part.status !== 'ok'}<span class="status {part.status}">{t.piece.partStatus[part.status]}</span>{/if}
									{#if flagged}<span class="marker" title={t.reports.markerTitle(t.feedbackValues.reportKind[flagged.kind], flagged.comment)}><Icon name="flag" size={11} />{t.reports.marker[flagged.status]}</span>{/if}
									{#each part.notes as note (note)}<span class="note">{note}</span>{/each}
									<!-- With tabs, the subfolder is the tab; a lone subfolder is still worth naming. -->
									{#if part.subfolder && sections.length < 2}<span class="note">{part.subfolder}</span>{/if}
								</span>
							{/if}
						</span>
						{#if part.status !== 'missing'}<span class="opens-elsewhere"><Icon name="external" size={14} /></span>{/if}
					</svelte:element>
					{#if canReport && part.status !== 'missing'}
						<button
							class="flag"
							title={t.reports.reportPart(part.label)}
							aria-label={t.reports.reportPart(part.label)}
							onclick={() => reportPart(part.id)}
						>
							<Icon name="flag" size={15} />
						</button>
					{/if}
					{#if canKeep(part)}
						{@const kept = offlineParts.has(part.id)}
						<button
							class="keep"
							class:kept
							class:beside-flag={canReport}
							title={kept ? t.pwa.removePart(part.label) : t.pwa.savePart(part.label)}
							aria-label={kept ? t.pwa.removePart(part.label) : t.pwa.savePart(part.label)}
							aria-pressed={kept}
							disabled={keeping === part.id || (!kept && !offlineParts.online)}
							onclick={() => toggleKeep(part)}
						>
							<Icon name={kept ? 'check' : 'download'} size={15} />
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/each}
	</div>
	{#if piece.parts.length}<p class="hint">{t.piece.driveHint}</p>{/if}
</section>
{/if}

{#if reportedMissing.length}
	<section class="block">
		<h2 class="ui-label">{t.piece.reportedMissing}</h2>
		<ul class="parts parts-card">
			{#each reportedMissing as report (report.id)}
				<li>
					<div class="part missing" title={t.piece.reportedMissingHint}>
						<span class="icon"><Icon name="file" size={16} /></span>
						<span class="label"><span class="name">{report.part}</span></span>
						<span class="status reported">{t.gaps.reported}</span>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if pieceReports.length}
	<p class="piece-marker">
		<Icon name="flag" size={12} />
		{t.reports.pieceMarker(pieceReports.map((report) => `${report.kind === 'recording' ? t.reports.recording : t.reports.wholePiece} – ${t.feedbackValues.reportKind[report.kind]}`).join(' · '))}
		{#if data.reports.canClose}· <a href="/meldungen">{t.nav.reports}</a>{/if}
	</p>
{/if}

<PieceNotes notes={data.notes} result={form} />
</div>

{#snippet pieceLinks(pieces: typeof data.moreByComposer)}
	<ul class="more-list">
		{#each pieces as other (other.id)}
			<li>
				<a href="/stuecke/{other.id}">
					<span class="more-title">{other.title}</span>
					{#if other.catalogue}<span class="muted">{other.catalogue}</span>{/if}
					{#each other.programs as program (program)}<span class="tag program">{program}</span>{/each}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<!-- Beside: only to know, nothing here changes the piece. -->
<aside class="side" aria-label={t.piece.about}>
	{#if piece.recordings.length || piece.audio.length}
		<!-- To hear and watch: one chip per movement, section or version, from "Hörbeispiel"; audio files from the folder below. -->
		<section class="block" id="hoerbeispiel" aria-labelledby="hoerbeispiel-title">
			<h2 class="ui-label" id="hoerbeispiel-title">{piece.recordings.length + piece.audio.length > 1 ? t.piece.recordings : t.piece.recording}</h2>
			<div class="ui-card listen-card">
				<RecordingCard recordings={piece.recordings} audio={piece.audio} title={piece.title} />
			</div>
		</section>
	{/if}

	{#if data.recordings.length}
		<!-- Our own recordings of it (#408): from the concerts' albums, starting where it starts. Small, beside the parts. -->
		<section class="block" aria-labelledby="ours-title">
			<h2 class="ui-label" id="ours-title">{t.albumLink.ours}</h2>
			<div class="ui-card listen-card ours">
				<p class="ours-lead">{t.albumLink.oursLead}</p>
				{#each data.recordings as recording (recording.id)}
					<div class="recording">
						<a href={recording.href}><strong>{recording.album}</strong>{recording.when ? ` · ${recording.when}` : ''}</a>
						<YoutubePlayer youtube={recording.youtube} start={recording.start} title={recording.title} />
					</div>
				{/each}
			</div>
		</section>
	{/if}

	{#if data.upcoming.length}
		<!-- Where the piece is next: the concert it's played at and the rehearsals that plan it. -->
		<section class="block">
			<h2 class="ui-label">{t.piece.upcoming}</h2>
			<ul class="ui-list">
				{#each data.upcoming as event (event.id)}
					<li><EventRow {event} /></li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if piece.besetzung.voices.length}
		<!-- The Besetzung as a seating plan (#249): to look at, so beside the parts. -->
		<section class="block" aria-labelledby="besetzung-title">
			<h2 class="ui-label" id="besetzung-title">{t.seating.title}</h2>
			<div class="ui-card besetzung">
				<OrchestraSeating voices={piece.besetzung.voices} missing={piece.besetzung.missing} score={piece.besetzung.score} soloists={piece.besetzung.soloists} />
			</div>
		</section>
	{/if}

	<section class="block">
		<h2 class="ui-label">{t.piece.playedAt}</h2>
		{#if data.playedAt.length}
			<ul class="ui-list">
				{#each data.playedAt as concert (concert.id)}
					<li><ConcertRow {concert} /></li>
				{/each}
			</ul>
		{:else}
			<p class="quiet">{data.sheet === 'ok' ? t.piece.playedAtNone : t.piece.playedAtNoSheet}</p>
		{/if}
	</section>

	{#if data.otherVersions.length}
		<section class="block">
			<h2 class="ui-label">{t.piece.otherVersions}</h2>
			{@render pieceLinks(data.otherVersions)}
		</section>
	{/if}
	{#if piece.composer && data.moreByComposer.length}
		<details class="block ui-disclosure more-by">
			<summary>{manyComposers(piece.composer) ? t.piece.moreByAny : t.piece.moreBy(piece.composer)} <span class="muted">{data.moreByComposer.length}</span></summary>
			{@render pieceLinks(data.moreByComposer)}
		</details>
	{/if}
</aside>

<!-- The organisers' work on the piece: who plays what, what to scan, the Drive folder. -->
<div class="tools">
	<PartAssignments assignments={data.assignments} result={form} />
	<ScanList scans={data.scans} />
	{#if data.folder}
		<PieceFolder
			pieceId={piece.id}
			tools={data.folder}
			existing={piece.parts.filter((part) => !part.subfolder).map((part) => part.fileName)}
			instruments={data.reports.instruments}
			common={data.reports.common}
			created={data.folderCreated}
			result={form}
			board={data.board}
			canEditBesetzung={data.canEditBesetzung}
		/>
	{/if}
</div>
</div>

<style>
	.ours {
		display: grid;
		gap: var(--space-3);
	}

	.background {
		display: grid;
		gap: var(--space-2);
		max-width: 720px;
		margin: var(--space-5) 0;
	}

	.background-add {
		margin: var(--space-3) 0;
	}

	.listen-card {
		padding: var(--space-3);
	}

	.ours-lead {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.recording {
		display: grid;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	/* The icon beside the first line; the text and the link share one left edge. */
	.loan {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: start;
		gap: var(--space-1) var(--space-3);
		margin-bottom: var(--space-5);
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: var(--accent-soft);
	}

	.loan.overdue {
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}

	.loan.due-soon {
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.loan :global(svg) {
		margin-top: 0.15em;
	}

	.loan p {
		margin: 0;
	}

	.loan a {
		grid-column: 2;
		justify-self: start;
	}

	.loan-hint {
		display: block;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.loan a {
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	/* The banner: the accent colour (a tinted surface in dark), deepening towards the picture on the right. */
	.piece-card {
		margin-bottom: var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
		overflow: hidden;
	}

	.hero {
		position: relative;
		display: grid;
		padding: var(--space-6) var(--space-5) var(--space-5);
		background: linear-gradient(115deg, var(--hero-from) 35%, var(--hero-to));
		color: var(--hero-ink);
		overflow: hidden;
	}

	/* The picture on the right, fading into the banner towards the text. */
	.portrait,
	.film,
	.art {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		pointer-events: none;
		mask-image: linear-gradient(to right, transparent, var(--brand-ink) 50%);
	}

	/* The portrait takes the banner's colour (luminosity blend), so any portrait suits any orchestra. */
	.portrait {
		width: min(42%, 280px);
		height: 100%;
		object-fit: cover;
		object-position: 50% 20%;
		filter: grayscale(1) contrast(1.08);
		mix-blend-mode: luminosity;
		opacity: 0.9;
	}

	/* A film's title logo (#312): whole, not cropped, in the banner's ink so any logo suits any orchestra. */
	.film {
		width: min(44%, 300px);
		height: 100%;
		padding: var(--space-5) var(--space-5) var(--space-6) 0;
		object-fit: contain;
		object-position: right center;
	}

	/* Logos in the banner's light ink: whatever their colours, they read on any orchestra's colour. */
	.film.logo {
		opacity: 0.9;
		transition: opacity var(--fast) var(--ease);
	}

	.film.logo.measuring {
		opacity: 0;
	}

	.film.logo.light {
		filter: grayscale(1) brightness(1.15);
	}

	.film.logo.dark {
		filter: grayscale(1) invert(1);
	}

	/*
	 * A logo on a plain background of its own (Interstellar's white on black): the background
	 * blends away (screen keeps only what's lighter than black), a light one turned dark first,
	 * and the edges fade out all round, so no box shows.
	 */
	.film.logo.on-dark,
	.film.logo.on-light {
		mix-blend-mode: screen;
		opacity: 0.85;
		mask-image: radial-gradient(ellipse 80% 70% at 65% 50%, var(--brand-ink) 55%, transparent 100%);
	}

	.film.logo.on-dark {
		filter: grayscale(1) contrast(1.4);
	}

	.film.logo.on-light {
		filter: grayscale(1) invert(1) contrast(1.4);
	}

	/* A photo (a musical's production) like a composer's portrait: the banner's colour, fading in. */
	.film.logo.photo {
		width: min(42%, 280px);
		padding: 0;
		object-fit: cover;
		object-position: center;
		filter: grayscale(1) contrast(1.08);
		mix-blend-mode: luminosity;
		opacity: 0.75;
	}

	/* An icon keeps its colours, a little quieter than a picture. */
	.film.icon {
		width: min(36%, 200px);
		opacity: 0.8;
	}

	.art {
		display: grid;
		align-items: center;
		width: min(40%, 220px);
		padding: var(--space-4) var(--space-5) var(--space-4) 0;
		color: var(--hero-ink);
		opacity: 0.22;
	}

	.credit {
		position: absolute;
		right: var(--space-3);
		bottom: var(--space-2);
		padding: 1px 6px;
		border-radius: var(--radius-xs);
		background: color-mix(in oklab, var(--hero-to) 80%, transparent);
		color: var(--hero-ink);
		font-size: var(--text-2xs);
	}

	.credit:hover {
		text-decoration: underline;
	}

	/* Room for the picture, so a long title doesn't run into the face. */
	.hero-text {
		position: relative;
		display: grid;
		gap: var(--space-2);
		max-width: 46rem;
		padding-right: min(32%, 200px);
	}

	.hero h1 {
		margin: 0;
		color: inherit;
		text-wrap: balance;
	}

	.eyebrow {
		margin: 0;
		font-weight: 600;
		opacity: 0.92;
	}

	.eyebrow a {
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
		text-underline-offset: 3px;
	}

	.eyebrow a:hover {
		text-decoration-color: currentColor;
	}

	/* "und mehr" after a medley's first two composers: reads on, opens the rest. */
	.more-composers {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		text-decoration: underline dotted;
		text-decoration-color: color-mix(in oklab, currentColor 50%, transparent);
		text-underline-offset: 3px;
	}

	.more-composers:hover {
		text-decoration-color: currentColor;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-1);
		font-size: var(--text-md);
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 12px;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--hero-ink) 16%, transparent);
		font-size: var(--text-xs);
		font-weight: 650;
	}

	.tag {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.tag.program {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	/* The facts under the banner, a cell each with hairlines between them, like the parts below. */
	/* Cells grow to fill their row, so a last row with fewer facts spans the whole width too. */
	.details {
		display: flex;
		flex-wrap: wrap;
		margin: 0;
	}

	.besetzung {
		padding: var(--space-4) var(--space-3) var(--space-4);
	}

	.detail {
		position: relative;
		display: grid;
		/* Two to a row even on a phone, so the facts stay a short block. */
		flex: 1 1 150px;
		align-content: center;
		gap: 1px;
		min-width: 0;
		min-height: 64px;
		padding: var(--space-3) var(--space-4) var(--space-3) calc(var(--space-4) + 36px + var(--space-3));
		box-shadow:
			0 1px 0 var(--hairline),
			1px 0 0 var(--hairline);
	}

	.detail-icon {
		position: absolute;
		top: 50%;
		left: var(--space-4);
		transform: translateY(-50%);
		display: grid;
		place-items: center;
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: var(--radius-control);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.detail dt {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.detail dd {
		margin: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.notices {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.piece-note {
		max-width: 62ch;
		margin: 0;
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-m);
		background: var(--surface-2);
		color: var(--text-muted);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.gaps {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--warn);
		font-size: var(--text-md);
	}

	/* The card's foot: the member's parts as full buttons, then the piece's tools small and quiet. */
	.card-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-top: 1px solid var(--hairline);
	}

	.tools-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-left: auto;
	}

	/* With no part of one's own the tools start on the left. */
	.card-actions > .tools-row:first-child {
		margin-left: 0;
	}

	/* On a phone the tools sit in two even columns instead of a ragged wrap. */
	@media (max-width: 559px) {
		.tools-row {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			width: 100%;
			margin-left: 0;
		}

		.tools-row .btn,
		.tools-row form,
		.tools-row form .btn {
			justify-content: flex-start;
			width: 100%;
		}
	}

	.tools-row .btn {
		border-color: transparent;
		color: var(--text-muted);
	}

	.tools-row .btn:hover {
		color: var(--text);
	}

	.tools-row .btn :global(svg) {
		color: var(--accent);
	}

	.tools-row .btn.active,
	.tools-row .again.mine {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.again .votes {
		font-weight: 700;
	}

	/* Below the card: doing on the left, knowing beside it, the organisers' tools last.
	   On a phone one column in that order. */
	.piece-body {
		display: grid;
		grid-template-areas: 'main' 'side' 'tools';
		gap: 0 var(--space-6);
	}

	.main {
		grid-area: main;
		min-width: 0;
	}

	.side {
		grid-area: side;
		min-width: 0;
	}

	.tools {
		grid-area: tools;
		min-width: 0;
	}

	@media (min-width: 880px) {
		.piece-body {
			grid-template-columns: minmax(0, 1fr) 320px;
			grid-template-rows: auto 1fr;
			grid-template-areas:
				'main side'
				'tools side';
		}
	}

	.quiet {
		margin: 0 var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.block {
		margin-bottom: var(--space-6);
	}

	/* A medley's songs: a cell across the whole card, the songs flowing in one paragraph with
	   dots between them, each composer quieter after its title. */
	.detail.songs {
		flex-basis: 100%;
		align-content: start;
	}

	.detail.songs .detail-icon {
		top: var(--space-3);
		transform: none;
	}

	.songs .count {
		margin-left: var(--space-1);
		font-weight: 500;
		letter-spacing: normal;
		text-transform: none;
	}

	.songs ol {
		display: inline;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.songs li {
		display: inline;
	}

	/* An eighth note between the songs, quiet in the accent colour; it ends a line, never starts one. */
	.songs li:not(:last-child)::after {
		content: '\00a0\266a  ';
		color: color-mix(in oklab, var(--accent) 70%, transparent);
		padding-inline: 0.45em;
		font-weight: 400;
	}

	.song-by {
		white-space: nowrap;
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.song-by a {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: color-mix(in oklab, currentColor 35%, transparent);
		text-underline-offset: 3px;
	}

	.song-by a:hover {
		color: var(--accent);
	}

	.sections {
		display: flex;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
		overflow-x: auto;
		scrollbar-width: none;
	}

	.section-tab {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
		min-height: 38px;
		padding: 0 14px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-md);
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	/* The complete work is for looking things up, so it's quieter until chosen. */
	.section-tab.complete:not(.active) {
		color: var(--text-muted);
	}

	.section-tab.active {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.badge {
		padding: 0 6px;
		border-radius: var(--radius-xs);
		background: color-mix(in oklab, var(--ok) 18%, transparent);
		color: var(--ok);
		font-size: var(--text-2xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.section-tab.active .badge {
		background: color-mix(in oklab, var(--accent-contrast) 25%, transparent);
		color: var(--accent-contrast);
	}

	.count {
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 500;
	}

	.section-tab.active .count {
		color: color-mix(in oklab, var(--accent-contrast) 80%, transparent);
	}

	.section-hint {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		margin: 0 0 var(--space-5) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.section-hint a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--accent);
		font-weight: 600;
	}

	/* All parts in one card; each family a quiet head over its rows, which sit in columns when
	   there's room, divided by hairlines. */
	.parts-card {
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
		overflow: hidden;
	}

	.group-head {
		margin: 0;
		padding: var(--space-3) var(--space-4) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.group-head:not(:first-child) {
		border-top: 1px solid var(--hairline);
	}

	.parts {
		display: grid;
		/* Two columns only where each still holds a long name, its line under it and the buttons. */
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		margin: 0 0 -1px;
		padding: 0;
		list-style: none;
	}

	.parts li {
		position: relative;
		box-shadow:
			0 1px 0 var(--hairline),
			1px 0 0 var(--hairline);
	}

	/* The member's own part: the row lightly tinted, its icon in the accent. */
	.parts li.own {
		background: color-mix(in oklab, var(--accent) 7%, var(--surface));
	}

	.own .icon {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.part {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 54px;
		height: 100%;
		padding: var(--space-2) var(--space-4);
		transition: background var(--fast) var(--ease);
	}

	a.part:hover {
		background: var(--surface-2);
	}

	.part.with-flag,
	.part.with-keep {
		padding-right: 48px;
	}

	.part.with-flag.with-keep {
		padding-right: 88px;
	}

	/* Keeping the part on the device (#62): left of the flag, green once it's there. */
	.keep {
		position: absolute;
		top: 50%;
		right: 8px;
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
		transform: translateY(-50%);
		opacity: 0.75;
		transition:
			opacity var(--fast) var(--ease),
			background var(--fast) var(--ease);
	}

	.keep.beside-flag {
		right: 46px;
	}

	li:hover .keep,
	.keep:focus-visible {
		opacity: 1;
	}

	.keep:hover {
		background: var(--accent-soft);
		color: var(--accent);
	}

	.keep.kept {
		color: var(--ok);
		opacity: 1;
	}

	.keep:disabled {
		cursor: default;
		opacity: 0.4;
	}

	.yours.kept {
		background: color-mix(in oklab, var(--ok) 14%, transparent);
		color: var(--ok);
	}

	.flag {
		position: absolute;
		top: 50%;
		right: 8px;
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
		transform: translateY(-50%);
		/* Quiet, but still 3:1 against the row (#141). */
		opacity: 0.75;
		transition:
			opacity var(--fast) var(--ease),
			background var(--fast) var(--ease);
	}

	li:hover .flag {
		opacity: 1;
	}

	.flag:hover,
	.flag:focus-visible {
		background: var(--accent-soft);
		color: var(--accent);
		opacity: 1;
	}

	/* Reported: a small muted word under the name, so it's known without shouting. */
	.marker {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 500;
		white-space: nowrap;
	}

	.piece-marker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		margin: 0 0 var(--space-4) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.piece-marker a {
		color: var(--accent);
	}

	.part.missing {
		color: var(--text-muted);
		cursor: default;
	}

	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-s);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.part.missing .icon {
		background: var(--surface-2);
		color: var(--text-muted);
	}

	.label {
		display: grid;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}

	/* Names break between words, never letter by letter. */
	.name {
		font-weight: 600;
		overflow-wrap: break-word;
		hyphens: auto;
	}

	.notes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
	}

	.note {
		padding: 0 6px;
		border-radius: var(--radius-xs);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--text-2xs);
	}

	.yours {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-2xs);
		font-weight: 650;
	}

	.status {
		flex: none;
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--warn);
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.status.missing {
		color: var(--danger);
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}

	.opens-elsewhere {
		display: grid;
		flex: none;
		color: var(--text-muted);
		opacity: 0;
		transition: opacity var(--fast) var(--ease);
	}

	.part:hover .opens-elsewhere,
	.part:focus-visible .opens-elsewhere {
		opacity: 1;
		color: var(--accent);
	}

	/* No hover on touch screens: the hint that a part opens elsewhere stays visible. */
	@media (hover: none) {
		.opens-elsewhere {
			opacity: 0.75;
		}
	}

	.placeholder {
		margin-bottom: var(--space-5);
		padding: var(--space-4) var(--space-5);
		border: 1px dashed var(--border);
		border-radius: var(--radius-l);
		color: var(--text-muted);
	}

	.hint {
		margin: var(--space-2) var(--space-1) 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.planned {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin-bottom: var(--space-2);
		color: var(--ok);
		font-size: var(--text-sm);
	}

	.more-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.more-list a {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		height: 100%;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		transition: background var(--fast) var(--ease);
	}

	.more-list a:hover {
		background: var(--surface-2);
	}

	.more-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.more-by[open] summary {
		margin-bottom: var(--space-3);
	}
</style>
