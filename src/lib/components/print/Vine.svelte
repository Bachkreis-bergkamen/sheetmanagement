<script lang="ts">
	import { BERRIES, VINE } from '#lib/print/vine.ts';

	/**
	 * The vine in the corners of the orchestra's posters, in the colour of the text around it. Sits in
	 * the top left corner of a positioned parent, `end` in the bottom right one.
	 */
	let { end = false }: { end?: boolean } = $props();
</script>

<svg class:end viewBox="0 0 340 340" aria-hidden="true">
	<path class="line" d={VINE} />
	<path d={BERRIES} />
</svg>

<style>
	svg {
		position: absolute;
		top: var(--vine-y, 2%);
		left: var(--vine-x, 2.6%);
		width: var(--vine-width, 19%);
		overflow: visible;
		color: var(--vine, currentColor);
		fill: currentColor;
	}

	.end {
		inset: auto var(--vine-x, 2.6%) var(--vine-y, 2%) auto;
		rotate: 180deg;
	}

	.line {
		fill: none;
		stroke: currentColor;
		stroke-width: 4;
		stroke-linecap: round;
	}
</style>
