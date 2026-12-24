<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { BoardFile } from '#lib/music/part-board.ts';
	import JobDialog from './JobDialog.svelte';

	/** Joining several PDFs of the folder into one, for one part. */
	let {
		files,
		suggested,
		rows,
		onmerge,
		onclose
	}: {
		files: BoardFile[];
		/** The part the files are for together: "Flöte 1 & 2". */
		suggested: string;
		rows: string[];
		/** `bin`: the single files go to the bin afterwards. */
		onmerge: (part: string, bin: boolean) => void;
		onclose: () => void;
	} = $props();

	const b = t.pieceFolder.board;
	const listId = $props.id();
	// svelte-ignore state_referenced_locally
	let part = $state(suggested);
	let bin = $state(false);
	let problem = $state('');
	let dialog = $state<JobDialog>();

	function confirm() {
		problem = part.trim() ? '' : b.namePart;
		if (problem) return;
		dialog?.close();
		onmerge(part.trim(), bin);
	}
</script>

<JobDialog bind:this={dialog} title={b.mergeTitle(files.length)} action={b.mergeButton} {problem} onconfirm={confirm} {onclose}>
	<ol>
		{#each files as file (file.id)}<li>{file.fileName}</li>{/each}
	</ol>
	<datalist id={listId}>
		{#each rows as text (text)}<option value={text}></option>{/each}
	</datalist>
	<label class="field">{b.mergedPart}<input list={listId} bind:value={part} /></label>
	<label class="check"><input type="checkbox" bind:checked={bin} />{b.binOriginals}</label>
</JobDialog>

<style>
	ol {
		list-style: decimal;
		margin: 0;
		padding: 0 0 0 1.5rem;
	}
</style>
