<script lang="ts">
	import { page } from '$app/state';
	import { tick, untrack } from 'svelte';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PieceNotes from '#lib/components/PieceNotes.svelte';
	import LoanNotice from '#lib/components/piece-page/LoanNotice.svelte';
	import PieceAbout from '#lib/components/piece-page/PieceAbout.svelte';
	import PieceActions from '#lib/components/piece-page/PieceActions.svelte';
	import PieceBanner from '#lib/components/piece-page/PieceBanner.svelte';
	import PieceConcerts from '#lib/components/piece-page/PieceConcerts.svelte';
	import PieceParts from '#lib/components/piece-page/PieceParts.svelte';
	import PieceTabs from '#lib/components/piece-page/PieceTabs.svelte';
	import ProblemReports from '#lib/components/ProblemReports.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { offlineParts, type OfflinePart } from '#lib/offline/parts.svelte.ts';
	import { concertMode } from '#lib/practice/concert-mode.svelte.ts';

	let { data, form } = $props();
	const piece = $derived(data.piece);

	/** One subject at a time; another piece starts with its sheet music again. */
	type Tab = 'music' | 'about' | 'concerts';
	let chosen = $state<{ piece: string; tab: Tab } | null>(null);
	const tab = $derived(chosen?.piece === piece.id ? chosen.tab : 'music');
	async function listen() {
		chosen = { piece: piece.id, tab: 'about' };
		await tick();
		document.getElementById(LISTEN)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}
	/** "Meine Noten" links straight to the Hörbeispiele. */
	const LISTEN = 'hoerbeispiel';
	$effect(() => {
		if (page.url.hash === `#${LISTEN}` && piece.id) untrack(() => void listen());
	});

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

<!-- One card: the banner, and at its foot what one can do. -->
<div class="piece-card">
	<PieceBanner {piece} banner={data.banner} canEdit={data.canEdit} />
	<PieceActions {data} onopen={openKept} onlisten={listen} />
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

<!-- Below the card one subject at a time. The organisers' work has pages of its own, behind "Bearbeiten". -->
<PieceTabs
	label={t.piece.views.label}
	tabs={[
		{ key: 'music', label: t.piece.views.music },
		{ key: 'about', label: t.piece.views.about },
		{ key: 'concerts', label: t.piece.views.concerts }
	]}
	bind:current={() => tab, (next) => (chosen = { piece: piece.id, tab: next })}
/>

<div id="panel-music" role="tabpanel" aria-labelledby="tab-music" hidden={tab !== 'music'}>
{#if piece.status === 'none'}
	<div class="ui-placeholder no-music">
		<p>{t.piece.noMusic}</p>
	</div>
{/if}

{#each data.loans as loan, i (i)}
	<LoanNotice {loan} canManage={data.canManageLoans} />
{/each}

<PieceNotes notes={data.notes} result={form} />

<PieceParts {data} {gaps} onopen={openKept} />

{#if pieceReports.length}
	<p class="piece-marker">
		<Icon name="flag" size={12} />
		{t.reports.pieceMarker(pieceReports.map((report) => `${report.kind === 'recording' ? t.reports.recording : t.reports.wholePiece} – ${t.feedbackValues.reportKind[report.kind]}`).join(' · '))}
		{#if data.reports.canClose}· <a href="/meldungen">{t.nav.reports}</a>{/if}
	</p>
{/if}

{#if data.assignments.length}
	<!-- Read only here; changed on the piece's "Noten" page. -->
	<details class="ui-card ui-disclosure assignments">
		<summary>{t.partAssignments.title} <span class="ui-muted">{data.assignments.length}</span></summary>
		<ul>
			{#each data.assignments as assignment, i (i)}
				<li>
					{t.partAssignments.plays(assignment.who, assignment.part)}
					{#if assignment.concert}<span class="ui-muted">{t.partAssignments.onlyConcert(assignment.concert)}</span>{/if}
				</li>
			{/each}
		</ul>
	</details>
{/if}

{#if canReport}
	<!-- One line for everything that isn't right with the sheet music; what one can do about it opens under it. -->
	<details class="help">
		<summary>{piece.parts.length ? t.scanWish.partMissing : t.scanWish.noMusic}</summary>
		<div class="help-ways">
			<a class="btn secondary small" href="/scan-wunsch?stueck={encodeURIComponent(piece.id)}">{t.scanWish.button}</a>
			<button class="btn secondary small" type="button" aria-expanded={reporting} onclick={() => (reporting = !reporting)}>{t.reports.report}</button>
		</div>
	</details>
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
</div>

<div id="panel-about" role="tabpanel" aria-labelledby="tab-about" hidden={tab !== 'about'}>
	<PieceAbout {data} editing={data.canEdit} />
</div>

<div id="panel-concerts" role="tabpanel" aria-labelledby="tab-concerts" hidden={tab !== 'concerts'}>
	<PieceConcerts {data} />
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
		margin: 0 0 var(--space-4) var(--space-1);
	}

	.help summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--text-muted);
		font-size: var(--text-sm);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		list-style: none;
	}

	.help summary::-webkit-details-marker {
		display: none;
	}

	.help-ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding-bottom: var(--space-3);
	}

	.assignments {
		margin-bottom: var(--space-4);
		padding-inline: var(--space-4);
	}

	.assignments ul {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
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
