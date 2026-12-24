<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { BoardFile } from '#lib/music/part-board.ts';
	import Icon from '../Icon.svelte';
	import BoardTag from './BoardTag.svelte';
	import { dragFile } from './drag.ts';

	/** One PDF of the folder on the Stimmen board, with what can be done to it. */
	let {
		file,
		from,
		rows,
		disabled,
		selected,
		crooked,
		ontoggle,
		onmove,
		onsplit,
		onfix,
		onrestore
	}: {
		file: BoardFile;
		/** The row it is on; none for a file no row takes. */
		from?: string;
		/** Every row of the board, to move it there. */
		rows: string[];
		disabled: boolean;
		selected: boolean;
		/** Its pages found crooked or on their side. */
		crooked?: number[];
		ontoggle: () => void;
		onmove: (part: string) => void;
		onsplit: () => void;
		onfix: () => void;
		onrestore: () => void;
	} = $props();

	const b = t.pieceFolder.board;
	const s = t.scanFix;
</script>

<li class="file" class:placeholder={file.status === 'missing'} draggable={!disabled} ondragstart={(event) => dragFile(event, { fileId: file.id, from })}>
	<span class="grip" aria-hidden="true"><Icon name="grip" size={14} /></span>
	{#if file.status !== 'missing'}
		<input type="checkbox" checked={selected} onchange={ontoggle} aria-label={b.select(file.fileName)} {disabled} />
	{/if}
	<span class="name">{file.fileName}</span>
	{#if file.status === 'missing'}<BoardTag tone="missing">{b.markedMissing}</BoardTag>{/if}
	{#if crooked}<BoardTag tone="warn">{s.wrong(crooked.join(', '), crooked.length)}</BoardTag>{/if}
	{#if file.straightened}<BoardTag>{s.straightened}</BoardTag>{/if}
	<span class="file-actions">
		<select
			aria-label={b.moveTo(file.fileName)}
			title={b.moveTo(file.fileName)}
			{disabled}
			value=""
			onchange={(event) => {
				const part = event.currentTarget.value;
				event.currentTarget.value = '';
				if (part) onmove(part);
			}}
		>
			<option value="">{b.move}</option>
			{#each rows.filter((text) => text !== from) as text (text)}<option value={text}>{text}</option>{/each}
		</select>
		{#if file.status !== 'missing' && file.mimeType === 'application/pdf'}
			<button class="btn ghost small" type="button" {disabled} onclick={onsplit} title={b.splitTitle(file.fileName)}>{b.splitButton}</button>
			<button class="btn ghost small" type="button" {disabled} onclick={onfix} title={s.title(file.fileName)}>{s.button}</button>
			{#if file.straightened}<button class="btn ghost small" type="button" {disabled} onclick={onrestore} title={s.restoreTitle(file.fileName)}>{s.restore}</button>{/if}
		{/if}
	</span>
</li>

<style>
	.file {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
		cursor: grab;
	}
	.file.placeholder .name {
		color: var(--text-muted);
	}
	.grip {
		display: grid;
		color: var(--text-muted);
	}
	.name {
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.file-actions {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: end;
		gap: 0.35rem;
		margin-left: auto;
	}
	.file-actions select {
		max-width: 9rem;
	}
</style>
