<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { beatMs, type PulseVerdict } from '#lib/practice/drills/rhythm.ts';

	/** How a pulse was kept through the silence: each beat early (up) or late, those missed, and the line it drifted along. */
	let { result, bpm, label }: { result: PulseVerdict; bpm: number; label: string } = $props();

	const tx = t.drills;
	const n = $derived(result.deviations.length);
	const window = $derived(Math.min(180, beatMs(bpm) * 0.3));
	const startAt = $derived(result.end - (result.drift / 4) * (n - 1));
	const xAt = (i: number) => 14 + (i * 272) / Math.max(1, n - 1);
	const yAt = (ms: number) => 45 + Math.max(-38, Math.min(38, (ms / window) * 30));
</script>

<svg class="drift" viewBox="0 0 300 92" role="img" aria-label={label}>
	<rect x="6" y="15" width="288" height="60" rx="4" class="band" />
	<line x1="6" x2="294" y1="45" y2="45" class="axis" />
	<text x="296" y="12" text-anchor="end" class="label">{tx.timing.early}</text>
	<text x="296" y="88" text-anchor="end" class="label">{tx.timing.late}</text>
	<line x1={xAt(0)} x2={xAt(n - 1)} y1={yAt(startAt)} y2={yAt(result.end)} class="trend" />
	{#each result.deviations as deviation, i (i)}
		{#if deviation === null}
			<path d="M{xAt(i) - 4} 41 l8 8 m0 -8 l-8 8" class="missed" />
		{:else}
			<circle cx={xAt(i)} cy={yAt(deviation)} r="4" class="point" class:far={Math.abs(deviation) > window * 0.6} />
		{/if}
	{/each}
</svg>

<style>
	.drift {
		width: min(100%, 420px);
		color: var(--text-muted);
	}

	.drift .band {
		fill: color-mix(in oklab, var(--ok) 12%, transparent);
	}

	.drift .axis {
		stroke: var(--ok);
		stroke-width: 1.5;
	}

	.drift .label {
		fill: currentColor;
		font-size: 8px;
	}

	.drift .trend {
		stroke: var(--accent);
		stroke-width: 1.5;
		stroke-dasharray: 4 3;
	}

	.drift .point {
		fill: var(--ok);
	}

	.drift .point.far {
		fill: var(--warn);
	}

	.drift .missed {
		fill: none;
		stroke: var(--danger);
		stroke-width: 2;
	}
</style>
