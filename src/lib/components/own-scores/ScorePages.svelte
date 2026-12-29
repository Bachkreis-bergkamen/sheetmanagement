<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import PageOrder from '../PageOrder.svelte';

	/** The pages of one of the member's own scores, to put them in order. */
	let {
		read,
		disabled,
		onorder
	}: {
		read: () => Promise<ArrayBuffer>;
		disabled: boolean;
		/** Which page (from 0) comes at each place. */
		onorder: (order: number[]) => void;
	} = $props();

	const tx = t.ownScores.form;
	let score = $state.raw<OpenScore | null>(null);
	let pages = $state.raw<{ index: number }[]>([]);
	let failed = $state(false);

	onMount(() => {
		let gone = false;
		import('#lib/music/score-reader.ts')
			.then(({ openScore }) => openScore('', read))
			.then((opened) => {
				if (gone) return void opened.destroy();
				pages = Array.from({ length: opened.doc.numPages }, (_, index) => ({ index }));
				score = opened;
			})
			.catch((cause) => {
				console.error('Showing the pages failed:', cause);
				failed = true;
			});
		return () => {
			gone = true;
			void score?.destroy();
		};
	});

	// One after the other, so a phone's memory holds one page at a time.
	let queue: Promise<unknown> = Promise.resolve();

	/** Drawn once it comes into view: a full score can have hundreds of pages. */
	function draw(canvas: HTMLCanvasElement, { open, index }: { open: OpenScore; index: number }) {
		const seen = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			seen.disconnect();
			queue = queue
				.then(async () => {
					if (!canvas.isConnected) return;
					const { renderPage } = await import('#lib/music/score-reader.ts');
					await renderPage(open, index + 1, canvas, 150);
					// As wide as its tile, not as it was drawn.
					canvas.style.width = '';
				})
				.catch((cause) => canvas.isConnected && console.error('A page preview failed:', cause));
		});
		seen.observe(canvas);
		return { destroy: () => seen.disconnect() };
	}
</script>

{#if failed}
	<p class="msg error" role="alert">{tx.pagesFailed}</p>
{:else if !score}
	<p class="ui-hint" role="status">{tx.pagesLoading}</p>
{:else if pages.length < 2}
	<p class="ui-hint">{tx.onePage}</p>
{:else}
	{@const open = score}
	<PageOrder
		{pages}
		label={tx.pages}
		name={(_, i) => t.offers.page(i + 1)}
		{disabled}
		onorder={(next) => {
			pages = next;
			onorder(next.map(({ index }) => index));
		}}
	>
		{#snippet picture(page)}<canvas use:draw={{ open, index: page.index }}></canvas>{/snippet}
	</PageOrder>
{/if}

<style>
	p {
		margin: 0;
	}

	canvas {
		width: 100%;
		aspect-ratio: 1 / 1.414;
		object-fit: contain;
		background: white;
	}
</style>
