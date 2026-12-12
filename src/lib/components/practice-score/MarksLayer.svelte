<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { markLines, strokePath, type MarkColor } from '#lib/practice/marks.ts';
	import type { PageMarks } from '#lib/practice/page-marks.svelte.ts';
	import type { Pen } from '#lib/practice/pen.svelte.ts';
	import type { SectionOffers } from '#lib/practice/section-offers.svelte.ts';
	import { pageUnder, pointOn, strokeWidthFor, type Box } from '#lib/practice/sheet-boxes.ts';

	/**
	 * The marks over the practice viewer's sheet (PracticeScore): the member's own, and those
	 * offered by the section, dashed, taken over with a tap. With the pen on, the pointer draws
	 * here, on the page it's over (two pages side by side, #414).
	 */
	let {
		size,
		boxes,
		own,
		pen,
		section,
		page = $bindable(),
		pinching,
		offered
	}: {
		/** The sheet on screen. */
		size: { width: number; height: number };
		boxes: Box[];
		own: PageMarks;
		pen: Pen;
		section: SectionOffers;
		/** The page the pen works on: on two pages the one last touched. */
		page: number;
		/** Two fingers are on the page: they zoom, they don't draw. */
		pinching: () => boolean;
		/** How many offered marks are on the pages shown; they take taps, so the layer is read out then. */
		offered: number;
	} = $props();

	const STROKE: Record<MarkColor, string> = { graphite: 'var(--mark-graphite)', red: 'var(--mark-red)', blue: 'var(--mark-blue)' };
	const strokeWidth = $derived(strokeWidthFor(boxes));

	/** Where the pointer is, 0–1 across and down `number`'s page. */
	function point(event: PointerEvent, element: Element, number = page) {
		return pointOn(element.getBoundingClientRect(), { x: event.clientX, y: event.clientY }, boxes, size.width, number);
	}

	function down(event: PointerEvent) {
		if (!pen.on || pinching()) return;
		event.preventDefault();
		const element = event.currentTarget as Element;
		// A new line starts on the page it's on; one being drawn stays on its own page.
		if (!pen.drawing) page = pageUnder(element.getBoundingClientRect(), event.clientX, boxes, size.width, page);
		if (!pen.down({ id: event.pointerId, type: event.pointerType, at: point(event, element) })) return;
		// Keeps the line going past the page's edge; a browser that won't still draws on the page.
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// Drawn without capture.
		}
	}
	function move(event: PointerEvent) {
		if (pinching()) return;
		const element = event.currentTarget as Element;
		// Pens report many points between frames; all of them make a smoother line.
		const coalesced = event.getCoalescedEvents?.();
		const events = coalesced?.length ? coalesced : [event];
		pen.move(event.pointerId, [...events.slice(0, -1), event].map((each) => point(each, element)));
	}
	function lift(event: PointerEvent) {
		pen.lift(event.pointerId);
	}
</script>

<svg
	class="marks"
	class:drawing={pen.on}
	viewBox="0 0 {size.width} {size.height}"
	width={size.width}
	height={size.height}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={lift}
	onpointercancel={lift}
	aria-hidden={offered ? undefined : 'true'}
>
	{#each boxes as box (box.number)}
		<g transform="translate({box.x} 0)">
			{#each [...own.on(box.number), ...(pen.drawing && page === box.number ? [pen.drawing] : [])] as stroke, i (i)}
				{#each markLines(stroke, box.width / box.height) as line, j (j)}
					<path d={strokePath(line, box.width, box.height)} stroke={STROKE[stroke.color]} stroke-width={strokeWidth} />
				{/each}
			{/each}
			<!-- Offered marks, dashed; a tap takes one over (a wide invisible line makes it easy to hit). -->
			{#each section.offered(box.number) as stroke, i (i)}
				<g
					class="offered"
					role="button"
					tabindex="0"
					aria-label={t.practice.share.take}
					onclick={(event) => (event.stopPropagation(), section.take(box.number, i))}
					onkeydown={(event) => (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), event.stopPropagation(), section.take(box.number, i))}
				>
					{#each markLines(stroke, box.width / box.height) as line, j (j)}
						{@const d = strokePath(line, box.width, box.height)}
						<path {d} class="hit" stroke-width={Math.max(18, strokeWidth * 6)} />
						<path {d} stroke={STROKE[stroke.color]} stroke-width={strokeWidth} stroke-dasharray="{strokeWidth * 2} {strokeWidth * 2}" />
					{/each}
				</g>
			{/each}
		</g>
	{/each}
</svg>

<style>
	.marks {
		position: absolute;
		inset: 0;
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
		pointer-events: none;
	}

	.marks.drawing {
		pointer-events: auto;
		touch-action: none;
		cursor: crosshair;
	}

	/* Offered marks take taps even while the page's own marks don't. */
	.offered {
		pointer-events: stroke;
		cursor: pointer;
		opacity: 0.75;
	}

	.offered:hover,
	.offered:focus-visible {
		opacity: 1;
		outline: none;
	}

	.offered .hit {
		stroke: var(--accent);
		stroke-opacity: 0;
	}

	.offered:hover .hit,
	.offered:focus-visible .hit {
		stroke-opacity: 0.18;
	}
</style>
