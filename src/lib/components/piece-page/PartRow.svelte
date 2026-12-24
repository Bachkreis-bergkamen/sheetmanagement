<script lang="ts">
	import { partGlyph } from '#lib/music/instrument-glyph.ts';
	import { offlineParts } from '#lib/offline/parts.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import InstrumentGlyph from '../InstrumentGlyph.svelte';
	import type { Part, PieceData } from './types.ts';

	/** One part in the piece's list: opens it, reports a problem with it, keeps it on the device. */
	let {
		part,
		own,
		flagged,
		subfolder,
		keepable,
		keeping,
		onopen,
		onreport,
		onkeep
	}: {
		part: Part;
		/** The member plays it. */
		own: boolean;
		/** What was reported about it and is still open. */
		flagged: PieceData['reports']['open'][number] | undefined;
		/** Its subfolder is worth naming: with tabs, the subfolder is the tab. */
		subfolder: boolean;
		/** It can be kept on this device (#62). */
		keepable: boolean;
		/** It's just being kept or removed. */
		keeping: boolean;
		onopen: (event: MouseEvent, part: Part) => void;
		/** Left out where nobody can report. */
		onreport: (() => void) | undefined;
		onkeep: () => void;
	} = $props();

	const kept = $derived(offlineParts.has(part.id));
</script>

<li class:own>
	<!-- A missing part is only a placeholder: nothing to open, so it isn't a link (and has no click handler). -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<svelte:element
		this={part.status === 'missing' ? 'div' : 'a'}
		class="part"
		class:with-flag={onreport && part.status !== 'missing'}
		class:with-keep={keepable}
		class:missing={part.status === 'missing'}
		href={part.status === 'missing' ? undefined : part.url}
		target={part.status === 'missing' || part.url.startsWith('/ueben/') ? undefined : '_blank'}
		rel={part.status === 'missing' || part.url.startsWith('/ueben/') ? undefined : 'noopener noreferrer'}
		title={part.fileName}
		onclick={part.status === 'missing' ? undefined : (event: MouseEvent) => onopen(event, part)}
	>
		<span class="icon">
			{#if part.kind === 'audio'}<Icon name="headphones" size={16} />{:else}<InstrumentGlyph glyph={partGlyph(part)} size={20} />{/if}
		</span>
		<span class="label">
			<span class="name">{part.label}</span>
			<!-- Everything about the part on a quiet line of its own, so a narrow row keeps the name whole. -->
			{#if own || kept || part.status !== 'ok' || flagged || part.notes.length || (subfolder && part.subfolder)}
				<span class="notes">
					{#if own}<span class="yours">{t.piece.yours}</span>{/if}
					{#if kept}<span class="yours kept">{t.pwa.offlineBadge}</span>{/if}
					{#if part.status !== 'ok'}<span class="status {part.status}">{t.piece.partStatus[part.status]}</span>{/if}
					{#if flagged}<span class="marker" title={t.reports.markerTitle(t.feedbackValues.reportKind[flagged.kind], flagged.comment)}><Icon name="flag" size={11} />{t.reports.marker[flagged.status]}</span>{/if}
					{#each part.notes as note (note)}<span class="note">{note}</span>{/each}
					<!-- With tabs, the subfolder is the tab; a lone subfolder is still worth naming. -->
					{#if subfolder && part.subfolder}<span class="note">{part.subfolder}</span>{/if}
				</span>
			{/if}
		</span>
		{#if part.status !== 'missing'}<span class="opens-elsewhere"><Icon name="external" size={14} /></span>{/if}
	</svelte:element>
	{#if onreport && part.status !== 'missing'}
		<button
			class="flag"
			title={t.reports.reportPart(part.label)}
			aria-label={t.reports.reportPart(part.label)}
			onclick={() => onreport()}
		>
			<Icon name="flag" size={15} />
		</button>
	{/if}
	{#if keepable}
		<button
			class="keep"
			class:kept
			class:beside-flag={!!onreport}
			title={kept ? t.pwa.removePart(part.label) : t.pwa.savePart(part.label)}
			aria-label={kept ? t.pwa.removePart(part.label) : t.pwa.savePart(part.label)}
			aria-pressed={kept}
			disabled={keeping || (!kept && !offlineParts.online)}
			onclick={onkeep}
		>
			<Icon name={kept ? 'check' : 'download'} size={15} />
		</button>
	{/if}
</li>

<style>
	li {
		position: relative;
		box-shadow:
			0 1px 0 var(--hairline),
			1px 0 0 var(--hairline);
	}

	/* The member's own part: the row lightly tinted, its icon in the accent. */
	li.own {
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
</style>
