<script lang="ts">
	import { onDestroy } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { cutsOf, cyclePage, hueOf, pageOwners, type Cut, type SplitTarget } from '#lib/music/board/split-plan.ts';
	import { evenPages } from '#lib/music/page-ranges.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import Icon from '../Icon.svelte';
	import JobDialog from './JobDialog.svelte';
	import PageReader from './PageReader.svelte';
	import PageThumbs from './PageThumbs.svelte';
	import RemoveButton from './RemoveButton.svelte';

	/** Cutting one PDF into parts: which part gets which pages, by typing them or clicking a page. */
	let {
		fileName,
		preview,
		parts,
		rows,
		plan,
		onsplit,
		onclose
	}: {
		fileName: string;
		/** The file opened with pdf.js for the page previews; freed with the window. */
		preview: OpenScore;
		/** The rows the file is on now, one part each to start with. */
		parts: string[];
		rows: string[];
		/** What to start with instead: parts and pages someone proposed. */
		plan?: SplitTarget[];
		/** `bin`: the whole file goes to the bin afterwards. */
		onsplit: (cuts: Cut[], bin: boolean) => void;
		onclose: () => void;
	} = $props();

	const b = t.pieceFolder.board;
	const listId = $props.id();
	// The window stays with the file it was opened for.
	// svelte-ignore state_referenced_locally
	const open = preview;
	const pages = open.doc.numPages;
	onDestroy(() => open.destroy());

	// svelte-ignore state_referenced_locally
	const names = parts.length >= 2 ? parts : ['', ''];
	const ranges = evenPages(pages, names.length);
	// svelte-ignore state_referenced_locally
	let targets = $state<SplitTarget[]>(plan?.map(({ part, pages }) => ({ part, pages })) ?? names.map((part, i) => ({ part, pages: ranges[i] })));
	let bin = $state(true);
	let problem = $state('');
	/** The page shown large to read it (null: all pages small). */
	let looking = $state<number | null>(null);
	let dialog = $state<JobDialog>();

	const owners = $derived(pageOwners(targets, pages));
	/** What each page says it goes to. */
	const goesTo = $derived(owners.map((owner) => (owner < 0 ? b.noPart : targets[owner].part || `${b.part} ${owner + 1}`)));

	function cycle(page: number) {
		cyclePage(targets, pages, page).forEach((text, i) => (targets[i].pages = text));
	}

	function confirm() {
		const cuts = cutsOf(targets, pages);
		problem = cuts === 'incomplete' ? b.checkTargets(pages) : cuts === 'samePart' ? b.samePart : '';
		if (typeof cuts === 'string') return;
		dialog?.close();
		onsplit(cuts, bin);
	}

	/** Escape in the large view goes back to all pages, not out of the window. */
	function cancel(event: Event) {
		if (looking === null) return;
		event.preventDefault();
		looking = null;
	}
</script>

<JobDialog bind:this={dialog} title={b.splitTitle(fileName)} action={b.splitButton} {problem} onconfirm={confirm} oncancel={cancel} {onclose}>
	<p class="muted">{b.splitLead(pages)} {b.pageHint}</p>
	{#if looking !== null}
		<PageReader {open} bind:page={looking} owner={owners[looking]} goesTo={goesTo[looking]} oncycle={cycle} onback={() => (looking = null)} />
	{:else}
		<PageThumbs {open} {owners} {goesTo} oncycle={cycle} onlook={(page) => (looking = page)} />
	{/if}
	<datalist id={listId}>
		{#each rows as text (text)}<option value={text}></option>{/each}
	</datalist>
	<ul>
		{#each targets as target, i (i)}
			<li style="--hue: {hueOf(i)}">
				<span class="swatch" aria-hidden="true"></span>
				<label class="field">{b.part}<input list={listId} bind:value={target.part} /></label>
				<label class="field">{b.pages}<input bind:value={target.pages} inputmode="numeric" placeholder="1-2" /></label>
				{#if targets.length > 2}<RemoveButton label={b.removeTarget} onclick={() => targets.splice(i, 1)} />{/if}
			</li>
		{/each}
	</ul>
	<button class="btn ghost small" type="button" onclick={() => targets.push({ part: '', pages: '' })}><Icon name="plus" size={14} />{b.addTarget}</button>
	<label class="check"><input type="checkbox" bind:checked={bin} />{b.binOriginal}</label>
</JobDialog>

<style>
	ul {
		display: grid;
		gap: var(--space-2);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: grid;
		grid-template-columns: auto 1fr 6rem auto;
		align-items: end;
		gap: var(--space-2);
	}
	.swatch {
		align-self: center;
		width: 0.9rem;
		height: 0.9rem;
		margin-top: 1.4rem;
		border-radius: 50%;
		background: oklch(62% 0.15 var(--hue));
	}
</style>
