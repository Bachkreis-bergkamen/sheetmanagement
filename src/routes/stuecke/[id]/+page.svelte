<script lang="ts">
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PartAssignments from '#lib/components/PartAssignments.svelte';
	import PieceNotes from '#lib/components/PieceNotes.svelte';
	import LoanNotice from '#lib/components/piece-page/LoanNotice.svelte';
	import PieceActions from '#lib/components/piece-page/PieceActions.svelte';
	import PieceBanner from '#lib/components/piece-page/PieceBanner.svelte';
	import PieceBeside from '#lib/components/piece-page/PieceBeside.svelte';
	import PieceDetails from '#lib/components/piece-page/PieceDetails.svelte';
	import PieceParts from '#lib/components/piece-page/PieceParts.svelte';
	import ProblemReports from '#lib/components/ProblemReports.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { offlineParts, type OfflinePart } from '#lib/offline/parts.svelte.ts';
	import { concertMode } from '#lib/practice/concert-mode.svelte.ts';

	let { data, form } = $props();
	const piece = $derived(data.piece);

	let reporting = $state(false);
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
	<PieceDetails {piece} editing={data.canEdit} />
	<PieceActions {data} onopen={openKept} />
</div>

{#if piece.info.notes || data.saved || form?.againError || data.again?.planned}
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
</div>
{/if}

<!-- Below the card: what one does on the left (the parts, the rehearsal notes), what one may
     want to know beside it (how it sounds, where it's played, its background). On a phone one
     column in that order. The organisers' work has pages of its own, behind "Bearbeiten". -->
<div class="piece-body">
<div class="main">
{#if piece.status === 'none'}
	<div class="ui-placeholder no-music">
		<p>{t.piece.noMusic}</p>
		{#if data.canManageMusic}<a class="btn secondary small" href="/stuecke/{encodeURIComponent(piece.id)}/noten"><Icon name="parts" size={16} />{t.piece.manageMusic}</a>{/if}
	</div>
{/if}

{#each data.loans as loan, i (i)}
	<LoanNotice {loan} canManage={data.canManageLoans} />
{/each}

<PieceParts {data} {gaps} onopen={openKept} />

{#if canReport}
	<!-- One line for everything that isn't right with the sheet music. -->
	<div class="help">
		<span>{piece.parts.length ? t.scanWish.partMissing : t.scanWish.noMusic}</span>
		<a href="/scan-wunsch?stueck={encodeURIComponent(piece.id)}">{t.scanWish.button}</a>
		<button type="button" aria-expanded={reporting} onclick={() => (reporting = !reporting)}>{t.reports.report}</button>
	</div>
{/if}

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
/>

{#if pieceReports.length}
	<p class="piece-marker">
		<Icon name="flag" size={12} />
		{t.reports.pieceMarker(pieceReports.map((report) => `${report.kind === 'recording' ? t.reports.recording : t.reports.wholePiece} – ${t.feedbackValues.reportKind[report.kind]}`).join(' · '))}
		{#if data.reports.canClose}· <a href="/meldungen">{t.nav.reports}</a>{/if}
	</p>
{/if}

<PieceNotes notes={data.notes} result={form} />
<!-- Read only here; changed on the piece's "Noten" page. -->
<PartAssignments assignments={{ list: data.assignments, form: null }} manage={data.canAssign ? `/stuecke/${encodeURIComponent(piece.id)}/noten#zuteilung` : undefined} />
</div>

<div class="side"><PieceBeside {data} /></div>
</div>

<style>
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

	.help {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-4);
		margin: 0 0 var(--space-6) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.help a,
	.help button {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.help a:hover,
	.help button:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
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

	/* Below the card: doing on the left, knowing beside it. On a phone one column in that order. */
	.piece-body {
		display: grid;
		gap: 0 var(--space-6);
	}

	.main,
	.side {
		min-width: 0;
	}

	@media (min-width: 880px) {
		.piece-body {
			grid-template-columns: minmax(0, 1fr) 320px;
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

	.no-music p {
		margin: 0;
	}

	.no-music {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}
</style>
