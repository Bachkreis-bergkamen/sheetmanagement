<script lang="ts">
	/**
	 * The vine in the corners of the orchestra's posters, in the colour of the text around it. Sits in
	 * the top left corner of a positioned parent, `end` in the bottom right one. The website's posters
	 * draw the same vine (bachkreis-seite, src/lib/poster-vine.ts).
	 */
	let { end = false }: { end?: boolean } = $props();
</script>

<svg class:end viewBox="0 0 340 340" aria-hidden="true">
	<path class="line" d="M46 34C110 4 170 22 214 62S330 104 330 62A30 30 0 0 0 270 62A20 20 0 0 0 310 62A11 11 0 0 0 288 62M120 23C158 40 170 62 170 96A24 24 0 0 1 122 96A15 15 0 0 1 152 96A8 8 0 0 1 136 96M214 62C214 30 228 8 250 8A16 16 0 0 1 250 40A9 9 0 0 1 250 22M78 18C81.8 -1.5 97.6 -13.8 117.4 -12.8C113.6 6.7 97.8 19 78 18M172 88C190.3 87.7 204.4 99.5 207.2 117.6C189 117.9 174.9 106.1 172 88M262 92C279.5 97.3 289.2 112.9 286.4 131C268.9 125.7 259.1 110.1 262 92M34 46 C4 110 22 170 62 214 S104 330 62 330 A30 30 0 0 1 62 270 A20 20 0 0 1 62 310 A11 11 0 0 1 62 288M23 120 C40 158 62 170 96 170 A24 24 0 0 0 96 122 A15 15 0 0 0 96 152 A8 8 0 0 0 96 136M62 214 C30 214 8 228 8 250 A16 16 0 0 0 40 250 A9 9 0 0 0 22 250M18 78 C-1.5 81.8 -13.8 97.6 -12.8 117.4 C6.7 113.6 19 97.8 18 78M88 172 C87.7 190.3 99.5 204.4 117.6 207.2 C117.9 189 106.1 174.9 88 172M92 262 C97.3 279.5 112.9 289.2 131 286.4 C125.7 268.9 110.1 259.1 92 262M44 44C70.9 46.8 90.7 66.6 93.5 93.5C66.6 90.7 46.8 70.9 44 44" />
	<path d="M11 34a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M25 20a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M31 40a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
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
