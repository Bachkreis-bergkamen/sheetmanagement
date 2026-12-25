<script lang="ts">
	import type { MusicLine } from '#lib/music/staff-lines.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import type { Box } from '#lib/practice/sheet-boxes.ts';

	/**
	 * Over the practice viewer's sheet, under the marks: the line that plays with the bar running
	 * through it; while tapping, the line tapped last and the next one, dashed.
	 */
	let { follower, boxes, next }: { follower: ScoreFollower; boxes: Box[]; next: { page: number; line: MusicLine } | null } = $props();

	/** A line's place on the sheet in pixels; null when its page isn't shown. */
	function place(page: number, { x0, x1, y0, y1 }: MusicLine) {
		const box = boxes.find((each) => each.number === page);
		return box && { left: box.x + x0 * box.width, width: (x1 - x0) * box.width, top: y0 * box.height, height: (y1 - y0) * box.height, box };
	}
	const line = $derived(follower.line && place(follower.line.page, follower.line));
	const ahead = $derived(next && place(next.page, next.line));
</script>

<div class="follow-layer" aria-hidden="true">
	{#if line}
		<div class="line" class:tapped={follower.tapping} style:left="{line.left}px" style:width="{line.width}px" style:top="{line.top}px" style:height="{line.height}px"></div>
		{#if follower.bar}
			<div class="now" style:height="{line.height}px" style:transform="translate({line.box.x + follower.bar.x * line.box.width}px, {line.top}px)"></div>
		{/if}
	{/if}
	{#if ahead}<div class="line ahead" style:left="{ahead.left}px" style:width="{ahead.width}px" style:top="{ahead.top}px" style:height="{ahead.height}px"></div>{/if}
</div>

<style>
	.follow-layer {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		/* On the white sheet in both schemes: the notes stay black under the colour. */
		mix-blend-mode: multiply;
	}

	.line {
		position: absolute;
		border-radius: var(--radius-xs);
		background: color-mix(in srgb, var(--brand) 14%, transparent);
	}

	.line.tapped {
		background: color-mix(in srgb, var(--brand) 38%, transparent);
	}

	.line.ahead {
		border: 2px dashed var(--brand);
		background: none;
	}

	.now {
		position: absolute;
		top: 0;
		left: -4px;
		width: 8px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--brand) 65%, transparent);
		will-change: transform;
	}

	/* Without motion the line alone says where the music is. */
	@media (prefers-reduced-motion: reduce) {
		.now {
			display: none;
		}

		.line:not(.tapped, .ahead) {
			background: color-mix(in srgb, var(--brand) 30%, transparent);
		}
	}
</style>
