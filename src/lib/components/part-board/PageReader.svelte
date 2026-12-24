<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { hueOf } from '#lib/music/board/split-plan.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import Icon, { type IconName } from '../Icon.svelte';

	/** One page of the file being cut, large, to read which part it is. */
	let {
		open,
		page = $bindable(),
		owner,
		goesTo,
		oncycle,
		onback
	}: {
		open: OpenScore;
		/** Counted from 0. */
		page: number;
		/** The part it goes to, -1 for none. */
		owner: number;
		/** The name of that part, as shown. */
		goesTo: string;
		oncycle: (page: number) => void;
		onback: () => void;
	} = $props();

	const b = t.pieceFolder.board;
	const ZOOMS = [1, 1.5, 2, 3];
	const pages = $derived(open.doc.numPages);
	let zoom = $state(0);

	const turn = (step: number) => (page = Math.min(pages - 1, Math.max(0, page + step)));
	const zoomBy = (step: number) => (zoom = Math.min(ZOOMS.length - 1, Math.max(0, zoom + step)));

	/** Arrow keys turn the pages, plus and minus zoom. */
	function keys(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') turn(event.key === 'ArrowRight' ? 1 : -1);
		else if (event.key === '+' || event.key === '-') zoomBy(event.key === '+' ? 1 : -1);
		else return;
		event.preventDefault();
	}

	/** Draws the page as wide as the view, times the zoom; wider scrolls sideways. */
	function draw(canvas: HTMLCanvasElement) {
		const width = canvas.parentElement?.clientWidth ?? 600;
		import('#lib/music/score-reader.ts')
			.then(({ renderPage }) => renderPage(open, page + 1, canvas, Math.floor((width - 8) * ZOOMS[zoom])))
			.catch((error) => console.error('A page failed to draw:', error));
	}
</script>

{#snippet iconButton(icon: IconName, label: string, disabled: boolean, onclick: () => void)}
	<button class="icon-btn" type="button" aria-label={label} title={label} {disabled} {onclick}><Icon name={icon} size={16} /></button>
{/snippet}

<!-- The keys turn pages for whoever is in the reader; every one has its button in the bar. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section aria-label={b.pageOf(page + 1, pages)} onkeydown={keys}>
	<div class="bar">
		<button class="btn ghost small" type="button" onclick={onback}><Icon name="back" size={14} />{b.allPages}</button>
		<span class="nav">
			{@render iconButton('back', b.prevPage, page === 0, () => turn(-1))}
			<span>{b.pageOf(page + 1, pages)}</span>
			{@render iconButton('chevron', b.nextPage, page === pages - 1, () => turn(1))}
		</span>
		<span class="nav">
			{@render iconButton('minus', b.zoomOut, zoom === 0, () => zoomBy(-1))}
			<span>{Math.round(ZOOMS[zoom] * 100)} %</span>
			{@render iconButton('plus', b.zoomIn, zoom === ZOOMS.length - 1, () => zoomBy(1))}
		</span>
		<button type="button" class="goes-to" class:unused={owner < 0} style="--hue: {hueOf(owner)}" aria-label={b.pageGoesTo(page + 1, goesTo)} onclick={() => oncycle(page)}>
			{goesTo}
		</button>
	</div>
	<!-- In focus from the start: the arrow keys scroll it too. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="page" style="--hue: {hueOf(owner)}" class:unused={owner < 0} tabindex="0" {@attach (node) => node.focus()}>
		{#key `${page}:${zoom}`}
			<canvas use:draw></canvas>
		{/key}
	</div>
</section>

<style>
	section {
		display: grid;
		gap: var(--space-2);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.nav {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}
	.icon-btn {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		cursor: pointer;
	}
	.icon-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.goes-to {
		margin-left: auto;
		padding: 0.25rem 0.75rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: 999px;
		background: var(--surface);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.page {
		max-height: 60vh;
		overflow: auto;
		padding: 0.25rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: var(--radius-m);
	}
	.goes-to.unused,
	.page.unused {
		border-color: var(--hairline);
	}
	canvas {
		display: block;
		background: white;
	}
</style>
