<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { BoardFile } from '#lib/music/part-board.ts';
	import Icon from '../Icon.svelte';
	import BoardTag from './BoardTag.svelte';
	import { dragFile } from './drag.ts';

	/** One PDF of the folder on the Stimmen board, with everything that can be done to it in one menu. */
	let {
		file,
		from,
		rows,
		disabled,
		merging,
		selected,
		crooked,
		ontoggle,
		onmove,
		onsplit,
		onfix,
		onrestore,
		onreplace
	}: {
		file: BoardFile;
		/** The row it is on; none for a file no row takes. */
		from?: string;
		/** Every row of the board, to move it there. */
		rows: string[];
		disabled: boolean;
		/** Files are being picked to merge: each shows its checkbox. */
		merging: boolean;
		selected: boolean;
		/** Its pages found crooked or on their side. */
		crooked?: number[];
		ontoggle: () => void;
		onmove: (part: string) => void;
		onsplit: () => void;
		onfix: () => void;
		onrestore: () => void;
		/** Another PDF in its place; left out where the row says it (several files, or only a placeholder). */
		onreplace?: (pdf: File) => void;
	} = $props();

	const b = t.pieceFolder.board;
	const s = t.scanFix;
	const uid = $props.id();
	const missing = $derived(file.status === 'missing');
	const isPdf = $derived(!missing && file.mimeType === 'application/pdf');

	let button = $state<HTMLButtonElement>();
	let menu = $state<HTMLElement>();
	/** The menu under its button, or above it near the bottom of the screen; it scrolls along with the page. */
	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button || !menu) return;
		const at = button.getBoundingClientRect();
		const above = at.bottom + menu.offsetHeight + 8 > window.innerHeight && at.top > menu.offsetHeight + 8;
		menu.style.top = `${window.scrollY + (above ? at.top - menu.offsetHeight - 4 : at.bottom + 4)}px`;
		menu.style.left = `${Math.max(8, at.right - menu.offsetWidth)}px`;
	}
	/** Closes the menu, then does it: what opens next shouldn't find it still there. */
	const run = (action: () => void) => () => {
		menu?.hidePopover();
		action();
	};
</script>

<li class="file" class:placeholder={missing} draggable={!disabled} ondragstart={(event) => dragFile(event, { fileId: file.id, from })}>
	{#if merging && !missing}
		<input type="checkbox" checked={selected} onchange={ontoggle} aria-label={b.select(file.fileName)} {disabled} />
	{/if}
	<span class="about">
		<span class="name">{file.fileName}</span>
		{#if missing}<BoardTag tone="missing">{b.markedMissing}</BoardTag>{/if}
		{#if crooked}<BoardTag tone="warn">{s.wrong(crooked.join(', '), crooked.length)}</BoardTag>{/if}
		{#if file.straightened}<BoardTag>{s.straightened}</BoardTag>{/if}
	</span>
	<button bind:this={button} class="more" type="button" popovertarget="{uid}-menu" aria-label={b.more(file.fileName)} title={b.more(file.fileName)} {disabled}>
		<Icon name="dots" size={20} />
	</button>
	<div bind:this={menu} class="menu" id="{uid}-menu" popover="auto" role="group" aria-label={b.more(file.fileName)} ontoggle={place}>
		<label class="move">
			{b.moveLabel}
			<select
				aria-label={b.moveTo(file.fileName)}
				{disabled}
				value=""
				onchange={(event) => {
					const part = event.currentTarget.value;
					event.currentTarget.value = '';
					if (part) run(() => onmove(part))();
				}}
			>
				<option value="">{b.choosePart}</option>
				{#each rows.filter((text) => text !== from) as text (text)}<option value={text}>{text}</option>{/each}
			</select>
		</label>
		{#if onreplace && !missing}
			<label class="item">
				<Icon name="up" size={16} />{b.replaceFile}
				<input
					class="sr-only"
					type="file"
					accept="application/pdf,.pdf"
					{disabled}
					onchange={(event) => {
						const pdf = event.currentTarget.files?.[0];
						event.currentTarget.value = '';
						if (pdf) run(() => onreplace(pdf))();
					}}
				/>
			</label>
		{/if}
		{#if isPdf}
			<button class="item" type="button" {disabled} onclick={run(onfix)} title={s.title(file.fileName)}><Icon name="sparkle" size={16} />{s.button}</button>
			<button class="item" type="button" {disabled} onclick={run(onsplit)} title={b.splitTitle(file.fileName)}><Icon name="file" size={16} />{b.splitButton}</button>
			{#if !selected}<button class="item" type="button" {disabled} onclick={run(ontoggle)}><Icon name="plus" size={16} />{b.mergeWith}</button>{/if}
			{#if file.straightened}<button class="item" type="button" {disabled} onclick={run(onrestore)} title={s.restoreTitle(file.fileName)}><Icon name="history" size={16} />{s.restore}</button>{/if}
		{/if}
	</div>
</li>

<style>
	.file {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		cursor: grab;
	}
	.about {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
	}
	.name {
		min-width: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}
	.more {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}
	.more:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.menu {
		/* On the page, not the window: it stays at its button while scrolling. */
		position: absolute;
		inset: auto;
		width: min(17rem, calc(100vw - 16px));
		margin: 0;
		padding: var(--space-2);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-raised, var(--shadow));
		cursor: default;
	}
	.move {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2) var(--space-2);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
	.move select {
		width: 100%;
	}
	.item {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-s);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-md);
		text-align: left;
		cursor: pointer;
	}
	.item:hover,
	.item:focus-visible,
	.item:focus-within {
		background: var(--surface-2);
	}
	.item :global(svg) {
		flex: none;
		color: var(--accent);
	}
</style>
