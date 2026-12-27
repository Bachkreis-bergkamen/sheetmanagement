<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { glyphOf } from '#lib/music/instrument-glyph.ts';
	import type { BoardSlot } from '#lib/music/part-board.ts';
	import Icon from '../Icon.svelte';
	import InstrumentGlyph from '../InstrumentGlyph.svelte';
	import BoardTag from './BoardTag.svelte';

	/** One part of the Besetzung: the files that fill it, or a place to drop one. */
	let {
		slot,
		disabled,
		files,
		ondrop,
		onupload,
		onmissing
	}: {
		slot: BoardSlot;
		disabled: boolean;
		/** The files on this row. */
		files: Snippet;
		ondrop: (event: DragEvent) => void;
		onupload: (file: File) => void;
		onmissing: () => void;
	} = $props();

	const b = t.pieceFolder.board;
	const empty = $derived(!slot.files.length);
	/** A single real file is replaced from its own menu; otherwise the row takes the upload. */
	const uploads = $derived(slot.files.length !== 1 || slot.files[0].status === 'missing');
	const unfilled = $derived(slot.files.every((file) => file.status === 'missing'));
	/** The instrument's drawing: "Solo Geige 2" is a violin. */
	const glyph = $derived(slot.kind === 'partitur' ? 'score' : glyphOf(slot.text.replace(/^Solo\s+/, '').replace(/\s+\d.*$/, '')));
	let over = $state(false);
</script>

<li
	class="row"
	class:over
	class:empty={empty && !slot.shared.length && !slot.standIns.length}
	ondragover={(event) => {
		event.stopPropagation();
		event.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={(event) => {
		event.stopPropagation();
		event.preventDefault();
		over = false;
		ondrop(event);
	}}
>
	<div class="slot">
		<span class="glyph" class:unfilled aria-hidden="true"><InstrumentGlyph {glyph} size={20} /></span>
		<strong>{slot.text}</strong>
		{#if empty && slot.shared.length}
			<BoardTag>{b.sharedFrom(slot.shared.map((file) => file.label).join(', '))}</BoardTag>
		{:else if empty && !slot.standIns.length}
			<BoardTag tone="missing">{b.noFile}</BoardTag>
		{/if}
		{#each slot.standIns as file (file.id)}<BoardTag>{file.label}</BoardTag>{/each}
	</div>
	{#if !empty}<ul>{@render files()}</ul>{/if}
	{#if uploads}
	<div class="row-actions">
		<label class="btn ghost small">
			<Icon name="up" size={14} />{unfilled ? b.uploadHere : b.replaceFile}
			<input
				class="sr-only"
				type="file"
				accept="application/pdf,.pdf"
				{disabled}
				onchange={(event) => {
					const file = event.currentTarget.files?.[0];
					event.currentTarget.value = '';
					if (file) onupload(file);
				}}
			/>
		</label>
		{#if empty && slot.kind !== 'partitur'}
			<button class="btn ghost small" type="button" {disabled} onclick={onmissing}>{b.markMissing}</button>
		{/if}
	</div>
	{/if}
</li>

<style>
	/* A line of the list: the part, its file, and what the row still needs. */
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--space-3);
		min-height: 3.5rem;
		padding: var(--space-1) var(--space-2) var(--space-1) var(--space-4);
		transition: background var(--fast) var(--ease);
	}
	.row:not(:first-child) {
		border-top: 1px solid var(--hairline);
	}
	.row.over {
		background: var(--accent-soft);
	}
	.slot {
		display: flex;
		flex: 0 0 13rem;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
	}
	/* The same tile as on the piece's page; grey while nothing is there to play from. */
	.glyph {
		display: grid;
		place-items: center;
		flex: none;
		width: 32px;
		height: 32px;
		border-radius: var(--radius-s);
		background: var(--accent-soft);
		color: var(--accent);
	}
	.glyph.unfilled {
		background: var(--surface-2);
		color: var(--text-muted);
	}
	ul {
		display: grid;
		flex: 1 1 14rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-left: auto;
	}
	label.btn {
		cursor: pointer;
	}
	/* On a phone the part stands over its file. */
	@media (max-width: 40rem) {
		.row {
			padding-block: var(--space-2);
		}
		.slot {
			flex-basis: 100%;
		}
		/* Under the name, not under the drawing. */
		ul {
			margin-left: calc(32px + var(--space-2));
		}
		.row-actions {
			margin-left: calc(var(--space-2) * -1);
		}
	}
</style>
