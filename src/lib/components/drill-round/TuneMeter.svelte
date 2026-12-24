<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { TUNED } from '#lib/practice/drills/together.ts';

	/** How far the note played is from pure, in cents, with where the piano's note lies; `cents` is null before anything is heard. */
	let { pure, cents }: { pure: number; cents: number | null } = $props();

	const tx = t.drills;
	const pianoAt = $derived(-pure);
	const shown = $derived(Math.max(-30, Math.min(30, cents ?? 0)));
</script>

<svg class="tuning" viewBox="0 0 260 46" role="img" aria-label={cents === null ? tx.listening : tx.tunedOff(cents)}>
	<line x1="10" x2="250" y1="22" y2="22" class="scale" />
	{#each [-30, -20, -10, 10, 20, 30] as tick (tick)}<line x1={130 + tick * 4} x2={130 + tick * 4} y1="18" y2="26" class="scale" />{/each}
	<rect x={130 - TUNED * 4} y="16" width={TUNED * 8} height="12" rx="3" class="zone" />
	<line x1="130" x2="130" y1="10" y2="34" class="pure" />
	<text x="130" y="44" text-anchor="middle" class="label">{tx.tunePure}</text>
	{#if Math.abs(pianoAt) >= 1}
		<line x1={130 + pianoAt * 4} x2={130 + pianoAt * 4} y1="12" y2="32" class="piano" />
		<text x={130 + pianoAt * 4} y="9" text-anchor="middle" class="label">{tx.tunePiano}</text>
	{/if}
	{#if cents !== null}<circle cx={130 + shown * 4} cy="22" r="6" class="needle" class:in={Math.abs(cents) <= TUNED} />{/if}
</svg>

<style>
	.tuning {
		width: min(100%, 360px);
		color: var(--text-muted);
	}

	.tuning .scale {
		stroke: currentColor;
		stroke-width: 1.2;
	}

	.tuning .zone {
		fill: color-mix(in oklab, var(--ok) 25%, transparent);
	}

	.tuning .pure {
		stroke: var(--ok);
		stroke-width: 2;
	}

	.tuning .piano {
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-dasharray: 2 2;
	}

	.tuning .label {
		fill: currentColor;
		font-size: 8px;
	}

	.tuning .needle {
		fill: var(--warn);
		transition: cx 0.15s;
	}

	.tuning .needle.in {
		fill: var(--ok);
	}
</style>
