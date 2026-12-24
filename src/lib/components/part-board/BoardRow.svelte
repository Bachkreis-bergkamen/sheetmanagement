<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import type { BoardSlot } from '#lib/music/part-board.ts';
	import Icon from '../Icon.svelte';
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
		<strong>{slot.text}</strong>
		{#if empty && slot.shared.length}
			<BoardTag>{b.sharedFrom(slot.shared.map((file) => file.label).join(', '))}</BoardTag>
		{:else if empty && !slot.standIns.length}
			<BoardTag tone="missing">{b.noFile}</BoardTag>
		{/if}
		{#each slot.standIns as file (file.id)}<BoardTag>{file.label}</BoardTag>{/each}
	</div>
	{#if empty}
		<p class="drop-hint">{b.dropHint}</p>
	{:else}
		<ul>{@render files()}</ul>
	{/if}
	<div class="row-actions">
		<label class="btn ghost small">
			<Icon name="up" size={14} />{empty ? b.uploadHere : b.replaceFile}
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
</li>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(6rem, 9rem) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		transition: background var(--fast) var(--ease);
	}
	.row.empty {
		border-style: dashed;
	}
	.row.over {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.slot {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.15rem;
		justify-items: start;
	}
	ul {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.drop-hint {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9em;
	}
	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		justify-content: end;
	}
	label.btn {
		cursor: pointer;
	}
	@media (max-width: 40rem) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
		.row-actions {
			justify-content: start;
		}
	}
</style>
