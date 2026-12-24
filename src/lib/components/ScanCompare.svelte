<script lang="ts">
	import { onMount } from 'svelte';
	import * as t from '#lib/i18n/texts.ts';
	import { unpackClean } from '#lib/music/scan-cleaner.ts';
	import type { PagePlan, Size } from '#lib/music/scan-fix.ts';
	import { drawPlan } from '#lib/music/scan-reader.ts';
	import { renderPage, type OpenScore } from '#lib/music/score-reader.ts';
	import Segmented from './Segmented.svelte';

	/**
	 * One page of a scan as large as it is read, before and after (#455): to see that no dot was
	 * lost. Both lie the same way, so switching shows only what the cleaning changed.
	 */
	let { score, number, size, plan, onclose }: { score: OpenScore; number: number; size: Size; plan: PagePlan; onclose: () => void } = $props();

	const s = t.scanFix;
	/** Wide enough to see every speck of the scan. */
	const WIDTH = 2000;

	let dialog: HTMLDialogElement;
	let view = $state<'before' | 'after'>('after');
	let pictures = $state.raw<{ before: HTMLCanvasElement; after: HTMLCanvasElement }>();
	let problem = $state(false);

	onMount(() => {
		dialog.showModal();
		load();
		return () => {
			// iOS counts every canvas against a small budget until it is empty.
			for (const canvas of pictures ? [pictures.before, pictures.after] : []) canvas.width = canvas.height = 0;
		};
	});

	async function load() {
		try {
			const before = document.createElement('canvas');
			await renderPage(score, number, before, WIDTH / (window.devicePixelRatio || 1));
			pictures = { before, after: plan.clean ? await unpackClean(plan.clean) : before };
		} catch (error) {
			console.error('Showing a page failed:', error);
			problem = true;
		}
	}
</script>

<dialog bind:this={dialog} aria-labelledby="scan-compare-title" {onclose}>
	<div class="bar">
		<h2 id="scan-compare-title">{s.page(number)}</h2>
		{#if plan.clean}<Segmented options={[{ value: 'before', label: s.before }, { value: 'after', label: s.after }]} bind:value={view} label={s.compare} />{/if}
		<button class="btn ghost" type="button" onclick={() => dialog.close()}>{s.close}</button>
	</div>
	{#if problem}
		<p class="msg error" role="alert">{s.cantShow}</p>
	{:else if pictures}
		{@const shown = pictures[view]}
		<!-- Scrolls, so the keyboard has to reach it. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="page" role="group" aria-label={s.page(number)} tabindex="0">
			<canvas aria-hidden="true" {@attach (canvas) => drawPlan(canvas, shown, size, plan)}></canvas>
		</div>
	{:else}
		<p class="msg info" role="status">{t.pieceFolder.board.reading}</p>
	{/if}
</dialog>

<style>
	dialog {
		width: min(72rem, calc(100vw - 1rem));
		max-width: none;
		height: calc(100dvh - 1rem);
		max-height: none;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-3);
		color: inherit;
		background: var(--surface);
	}
	dialog[open] {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: var(--space-3);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}
	/* The way out stays beside the title. */
	@media (max-width: 30rem) {
		.bar :global(.segmented) {
			order: 1;
			width: 100%;
		}
	}
	.page {
		min-height: 0;
		overflow: auto;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-hair);
	}
	/* On a phone larger than the screen: single dots have to be seen. */
	canvas {
		display: block;
		width: 100%;
		min-width: 50rem;
		height: auto;
		background: white;
	}
</style>
