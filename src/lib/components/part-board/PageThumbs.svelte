<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { hueOf } from '#lib/music/board/split-plan.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import Icon from '../Icon.svelte';

	/** Every page of the file being cut, small, in the colour of the part it goes to. */
	let {
		open,
		owners,
		goesTo,
		oncycle,
		onlook
	}: {
		open: OpenScore;
		/** The part each page goes to, -1 for none. */
		owners: number[];
		/** The name of that part, as shown. */
		goesTo: string[];
		oncycle: (page: number) => void;
		onlook: (page: number) => void;
	} = $props();

	const b = t.pieceFolder.board;

	function thumb(canvas: HTMLCanvasElement, page: number) {
		import('#lib/music/score-reader.ts')
			.then(({ renderPage }) => renderPage(open, page + 1, canvas, 240))
			// Drawn sharp, then as wide as its tile, landscape pages as they are.
			.then(() => {
				canvas.style.width = '';
				canvas.style.aspectRatio = 'auto';
			})
			.catch((error) => console.error('A page preview failed:', error));
	}
</script>

<ol>
	{#each owners as owner, page (page)}
		<li>
			<button type="button" class="thumb" class:unused={owner < 0} style="--hue: {hueOf(owner)}" aria-label={b.pageGoesTo(page + 1, goesTo[page])} onclick={() => oncycle(page)}>
				<canvas use:thumb={page}></canvas>
				<span class="page-no">{page + 1}</span>
				<span class="goes">{goesTo[page]}</span>
			</button>
			<button class="lens" type="button" aria-label={b.lookAt(page + 1)} title={b.lookAt(page + 1)} onclick={() => onlook(page)}><Icon name="search" size={14} /></button>
		</li>
	{/each}
</ol>

<style>
	ol {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: var(--space-2);
		max-height: 50vh;
		overflow-y: auto;
		list-style: none;
		margin: 0;
		padding: 0.25rem;
	}
	li {
		position: relative;
	}
	.thumb {
		position: relative;
		display: grid;
		gap: 0.25rem;
		width: 100%;
		padding: 0.3rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.thumb.unused {
		border-color: var(--hairline);
		opacity: 0.55;
	}
	canvas {
		width: 100%;
		height: auto;
		aspect-ratio: 1 / 1.414;
		background: white;
	}
	.page-no {
		position: absolute;
		top: 0.4rem;
		left: 0.4rem;
		padding: 0 0.35rem;
		border-radius: 999px;
		font-size: var(--text-2xs);
		font-weight: 700;
		color: white;
		background: oklch(45% 0.12 var(--hue));
	}
	.thumb.unused .page-no {
		background: var(--text-muted);
	}
	.goes {
		font-size: var(--text-2xs);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.lens {
		position: absolute;
		top: 0.45rem;
		right: 0.45rem;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border: 1px solid var(--hairline);
		border-radius: 50%;
		background: var(--surface);
		color: inherit;
		cursor: zoom-in;
	}
	.lens:hover,
	.lens:focus-visible {
		background: var(--surface-2, var(--surface));
		border-color: currentColor;
	}
</style>
