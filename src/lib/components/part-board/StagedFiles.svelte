<script lang="ts" module>
	/** A PDF from the computer, with the part it will be uploaded as. */
	export interface Staged {
		file: File;
		part: string;
	}
</script>

<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import BoardTag from './BoardTag.svelte';
	import { dragStaged } from './drag.ts';
	import RemoveButton from './RemoveButton.svelte';

	/** New PDFs with the parts the app read from their names, to check before they are uploaded. */
	let { staged = $bindable(), rows, disabled, onupload }: { staged: Staged[]; rows: string[]; disabled: boolean; onupload: () => void } = $props();

	const b = t.pieceFolder.board;
	const listId = $props.id();
</script>

<div class="staged">
	<h3 class="ui-label">{b.newFiles}</h3>
	<datalist id={listId}>
		{#each rows as text (text)}<option value={text}></option>{/each}
	</datalist>
	<ul>
		{#each staged as item, i (item.file)}
			<li draggable="true" ondragstart={(event) => dragStaged(event, i)}>
				<span class="name">{item.file.name}</span>
				<span class="arrow"><Icon name="arrow" size={14} /></span>
				<span class="field"><input list={listId} bind:value={item.part} placeholder={b.whichPart} aria-label={b.partFor(item.file.name)} {disabled} /></span>
				{#if !item.part.trim()}<BoardTag tone="warn">{t.pieceFolder.unclear}</BoardTag>{:else if !rows.includes(item.part.trim())}<BoardTag>{b.notARow}</BoardTag>{/if}
				<RemoveButton label={t.pieceFolder.discard} {disabled} onclick={() => (staged = staged.filter((_, j) => j !== i))} />
			</li>
		{/each}
	</ul>
	<div class="actions">
		<button class="btn primary" type="button" disabled={disabled || staged.some((item) => !item.part.trim())} onclick={onupload}>
			<Icon name="up" size={16} />{t.pieceFolder.upload(staged.length)}
		</button>
		<button class="btn ghost" type="button" {disabled} onclick={() => (staged = [])}>{t.pieceFolder.discard}</button>
	</div>
</div>

<style>
	.staged {
		display: grid;
		gap: var(--space-2);
	}
	h3 {
		margin: 0;
	}
	ul {
		display: grid;
		gap: var(--space-2);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		cursor: grab;
	}
	.field {
		flex: 1 1 10rem;
	}
	.name {
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	/* On a phone the part goes below its file, the cross beside the name. */
	@media (max-width: 40rem) {
		li {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			justify-items: start;
			gap: 0.25rem 0.5rem;
		}
		.arrow {
			display: none;
		}
		.field {
			grid-column: 1 / -1;
			grid-row: 2;
			justify-self: stretch;
		}
		li > :global(.tag) {
			grid-column: 1 / -1;
			grid-row: 3;
		}
	}
</style>
