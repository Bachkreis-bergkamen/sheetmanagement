<script lang="ts">
	import Crumbs from '#lib/components/Crumbs.svelte';
	import FactsText from '#lib/components/FactsText.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PartAssignments from '#lib/components/PartAssignments.svelte';
	import PieceFolder from '#lib/components/PieceFolder.svelte';
	import PieceNotes from '#lib/components/PieceNotes.svelte';
	import LoanNotice from '#lib/components/piece-page/LoanNotice.svelte';
	import PieceActions from '#lib/components/piece-page/PieceActions.svelte';
	import PieceBanner from '#lib/components/piece-page/PieceBanner.svelte';
	import PieceBeside from '#lib/components/piece-page/PieceBeside.svelte';
	import PieceDetails from '#lib/components/piece-page/PieceDetails.svelte';
	import PieceParts from '#lib/components/piece-page/PieceParts.svelte';
	import ProblemReports from '#lib/components/ProblemReports.svelte';
	import ScanList from '#lib/components/ScanList.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { offlineParts, type OfflinePart } from '#lib/offline/parts.svelte.ts';
	import { concertMode } from '#lib/practice/concert-mode.svelte.ts';

	let { data, form } = $props();
	const piece = $derived(data.piece);

	// Reporting a single part opens the form with that part chosen.
	let reporting = $state(false);
	let reportFile = $state('');
	const canReport = $derived(data.reports.state === 'ready');
	// Reports about the whole piece or its Hörbeispiel: one muted line under the parts.
	const pieceReports = $derived(data.reports.open.filter((report) => !report.fileId && !(report.kind === 'missing' && report.part)));
	const gaps = $derived(
		piece.parts.filter((part) => part.status !== 'ok' && part.kind !== 'sonstiges' && part.kind !== 'audio').length
	);

	// Parts kept on this device (#62) open in the app's viewer without a connection.
	$effect(() => offlineParts.start(data.features.offline));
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

<!-- One card: the banner, the facts underneath, and at its foot what one can do. -->
<div class="piece-card">
	<PieceBanner {piece} banner={data.banner} />
	<PieceDetails {piece} />
	<PieceActions {data} {canReport} bind:reporting onopen={openKept} />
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
	<p class="ui-placeholder no-music">{t.piece.noMusic}</p>
{/if}

{#each data.loans as loan, i (i)}
	<LoanNotice {loan} canManage={data.canManageLoans} />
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

<PieceParts {data} onopen={openKept} onreport={canReport ? (id) => ((reportFile = id), (reporting = true)) : undefined} />

{#if canReport}
	<p class="scan-wish">{piece.parts.length ? t.scanWish.partMissing : t.scanWish.noMusic} <a href="/scan-wunsch?stueck={encodeURIComponent(piece.id)}">{t.scanWish.button}</a></p>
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

<div class="side"><PieceBeside {data} /></div>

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
	.background {
		display: grid;
		gap: var(--space-2);
		max-width: 720px;
		margin: var(--space-5) 0;
	}

	.background-add {
		margin: var(--space-3) 0;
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

	.notices {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.scan-wish {
		margin: 0 0 var(--space-5) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.scan-wish a {
		color: var(--accent);
		font-weight: 600;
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

	.planned {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin-bottom: var(--space-2);
		color: var(--ok);
		font-size: var(--text-sm);
	}

	.no-music {
		margin-bottom: var(--space-5);
	}
</style>
