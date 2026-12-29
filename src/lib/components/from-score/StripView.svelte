<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { drawPicture } from '#lib/music/part-paper.ts';
	import type { Strip } from '#lib/music/part-strip.ts';

	interface Box {
		x: number;
		y: number;
		width: number;
		height: number;
	}

	/** One line cut from the score; its free-standing signs can be left out or put in with a tap. */
	let { strip, n, erasing, onword, onerase }: { strip: Strip; n: number; erasing: boolean; onword: (word: number) => void; onerase: (box: Box) => void } = $props();
	const tx = t.fromScore;

	/** Wide enough to read, small enough that a phone holds a whole part of them. */
	const WIDTH = 1300;
	const LEFT_OUT = 0.28;
	let canvas = $state<HTMLCanvasElement>();
	$effect(() => {
		if (!canvas) return;
		const scale = WIDTH / strip.width;
		canvas.width = WIDTH;
		canvas.height = Math.ceil(strip.height * scale);
		const context = canvas.getContext('2d')!;
		context.imageSmoothingQuality = 'high';
		context.scale(scale, scale);
		drawPicture(context, strip.staff);
		for (const word of strip.words) {
			context.globalAlpha = word.kept ? 1 : LEFT_OUT;
			drawPicture(context, word, word.above ? 70 : 0);
		}
	});
	const share = (part: number, whole: number) => `${((100 * part) / whole).toFixed(2)}%`;

	/** The box being drawn with the eraser, in the strip's pixels. */
	let from: { x: number; y: number } | null = null;
	let box = $state.raw<Box | null>(null);
	function point(event: PointerEvent) {
		const place = (event.currentTarget as HTMLElement).getBoundingClientRect();
		return { x: ((event.clientX - place.left) / place.width) * strip.width, y: ((event.clientY - place.top) / place.height) * strip.height };
	}
	function start(event: PointerEvent) {
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		from = point(event);
	}
	function move(event: PointerEvent) {
		if (!from) return;
		const to = point(event);
		box = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) };
	}
	function end() {
		if (box && box.width > 3 && box.height > 3) onerase(box);
		from = box = null;
	}
	const room = $derived(strip.gap * 0.5);
</script>

<!-- Reachable by keyboard, as it scrolls sideways on a phone. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="group" tabindex="0" aria-label={tx.line(n)}>
	<div class="strip">
		<canvas bind:this={canvas}></canvas>
		{#each strip.words as word, i (i)}
			<button
				type="button"
				class:out={!word.kept}
				style:left={share(word.x - room, strip.width)}
				style:top={share(word.y - room, strip.height)}
				style:width={share(word.width + 2 * room, strip.width)}
				style:height={share(word.height + 2 * room, strip.height)}
				aria-label={word.kept ? tx.takeOut(i + 1) : tx.putIn(i + 1)}
				onclick={() => onword(i)}
			></button>
		{/each}
		{#if erasing}
			<div class="eraser" role="presentation" onpointerdown={start} onpointermove={move} onpointerup={end} onpointercancel={() => (from = box = null)}>
				{#if box}<span style:left={share(box.x, strip.width)} style:top={share(box.y, strip.height)} style:width={share(box.width, strip.width)} style:height={share(box.height, strip.height)}></span>{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.scroll {
		overflow-x: auto;
	}

	/* On a phone the line is wider than the screen, so its signs stay large enough to tap. */
	.strip {
		position: relative;
		min-width: 760px;
		background: white;
	}

	canvas {
		display: block;
		width: 100%;
		height: auto;
	}

	button {
		position: absolute;
		padding: 0;
		border: 1px solid color-mix(in oklab, var(--ok) 60%, transparent);
		border-radius: var(--radius-xs);
		background: none;
		cursor: pointer;
	}

	.eraser {
		position: absolute;
		inset: 0;
		cursor: crosshair;
		touch-action: none;
	}

	.eraser span {
		position: absolute;
		border: 1px solid var(--danger);
		background: color-mix(in oklab, var(--danger) 18%, transparent);
	}

	button.out {
		border-color: var(--warn);
		border-style: dashed;
	}

	button:hover {
		background: color-mix(in oklab, var(--accent) 18%, transparent);
	}

	button:focus-visible {
		outline: 2px solid var(--accent);
	}
</style>
