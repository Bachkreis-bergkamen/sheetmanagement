<script lang="ts">
	import { partGlyph } from '#lib/music/instrument-glyph.ts';
	import { groupParts } from '#lib/music/part-groups.ts';
	import { offlineParts } from '#lib/offline/parts.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import FlexVoices from './FlexVoices.svelte';
	import PartRow from './PartRow.svelte';
	import type { Part, PieceData } from './types.ts';

	/** The piece's parts, a movement at a time where it has several, in one card by family. */
	let {
		data,
		gaps,
		onopen
	}: {
		data: PieceData;
		/** Parts missing, empty or without all their pages. */
		gaps: number;
		/** A part was tapped; offline this opens the copy kept on the device. */
		onopen: (event: MouseEvent, part: Part) => void;
	} = $props();

	const piece = $derived(data.piece);

	// A symphony may have sections: what is played, single movements, the complete work.
	// The chosen tab belongs to one piece, so another piece opens on its own first section.
	let chosen = $state<{ piece: string; key: string } | null>(null);
	const sections = $derived(piece.sections);
	const current = $derived(
		sections.find((section) => chosen?.piece === piece.id && section.key === chosen.key) ?? sections[0]
	);
	const shown = $derived(current ? piece.parts.filter((part) => part.section === current.key) : piece.parts);

	const groups = $derived(groupParts(shown));
	/** Some of them open in Google Drive, which needs access to the folder; PDFs open in the app. */
	const inDrive = $derived(shown.some((part) => part.status !== 'missing' && !part.url.startsWith('/')));
	const manage = $derived(`/stuecke/${encodeURIComponent(piece.id)}/noten`);

	// Whoever has a part of their own opens it at the top of the page: the others wait behind one tap.
	// Those who look after the sheet music, and everyone else, see all of them.
	const folded = $derived(!data.canManageMusic && data.mine.some((part) => part.status !== 'missing'));
	const mineIds = $derived(new Set(data.mine.map((part) => part.id)));
	// A part someone reported gets a quiet word beside its name, nothing louder.
	const reported = $derived(new Map(data.reports.open.filter((report) => report.fileId).map((report) => [report.fileId, report])));
	// Reported as missing but not confirmed yet: shown greyed out, there's no file.
	const reportedMissing = $derived(data.reports.open.filter((report) => report.kind === 'missing' && report.part && !report.fileId));

	// Any part kept on this device (#62), one at a time, opened in the app's viewer without a connection.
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
</script>

{#snippet row(part: Part)}
	<PartRow
		{part}
		own={mineIds.has(part.id)}
		flagged={reported.get(part.id)}
		subfolder={sections.length < 2}
		keepable={canKeep(part)}
		keeping={keeping === part.id}
		{onopen}
		onkeep={() => toggleKeep(part)}
	/>
{/snippet}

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
	<div class="head">
		<h2 class="ui-label" id="parts-title">{t.piece.partsTitle}</h2>
		<div class="ui-actions">
			{#if piece.folderUrl}<a href={piece.folderUrl} target="_blank" rel="noopener noreferrer nofollow"><Icon name="folder" size={16} />{t.piece.folder}</a>{/if}
			{#if data.canManageMusic}
				<a href={manage}><Icon name="edit" size={16} />{t.piece.manageMusic}</a>
			{:else if data.canAssign}
				<a href="{manage}#zuteilung"><Icon name="parts" size={16} />{t.piece.assignParts}</a>
			{/if}
		</div>
	</div>
	{#if gaps > 0}<p class="gaps"><Icon name="alert" size={16} />{t.piece.missingSummary(gaps)}</p>{/if}
	<svelte:element this={folded ? 'details' : 'div'} class="parts-card" class:ui-disclosure={folded}>
	{#if folded}<summary>{t.piece.allParts(shown.filter((part) => part.status !== 'missing' && part.kind !== 'audio').length)}</summary>{/if}
	{#each groups as group (`${current?.key}:${group.key}`)}
		<h3 class="group-head">{t.piece.groups[group.key]}</h3>
		{@const flex = group.parts.filter((part) => part.flex)}
		{@const others = group.parts.filter((part) => !part.flex)}
		<!-- A flexible arrangement: its voices in one key at a time, not every voice in every key at once. -->
		{#if flex.length}{#key piece.id}<FlexVoices parts={flex} preset={data.flexKey} {row} />{/key}{/if}
		{#if others.length}
			<ul class="parts">
				{#each others as part (part.id)}{@render row(part)}{/each}
			</ul>
		{/if}
	{/each}
	</svelte:element>
	{#if inDrive}<p class="hint">{t.piece.driveHint}</p>{/if}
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

<style>
	.block {
		margin-bottom: var(--space-4);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 var(--space-4);
		margin: 0 var(--space-1) var(--space-2);
	}

	.head .ui-label {
		margin: 0;
	}

	.gaps {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 var(--space-1) var(--space-2);
		color: var(--warn);
		font-size: var(--text-sm);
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

	.parts-card summary {
		padding: var(--space-2) var(--space-4);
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

	/* A family's last part without a neighbour takes the whole row, so no empty cell stays beside it. */
	.parts > :global(li:last-child:nth-child(odd)) {
		grid-column: 1 / -1;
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

	.status {
		flex: none;
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--warn);
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}

	.hint {
		margin: var(--space-2) var(--space-1) 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}
</style>
