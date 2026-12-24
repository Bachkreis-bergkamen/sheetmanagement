<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { percentThere } from '#lib/music/percent-there.ts';
	import type { VoiceCount } from '#lib/music/types.ts';

	/** How much of a piece's Besetzung is in the archive: green for what is there, red for what is missing. */
	let { voices }: { voices: VoiceCount } = $props();
	const percent = $derived(percentThere(voices));
	const said = $derived(t.pieces.voicesThere(voices.there, voices.total, percent));
</script>

<span class="voices" title={said}>
	<span class="bar" aria-hidden="true"><span style:width="{percent}%"></span></span>
	<span class="percent" aria-hidden="true">{t.pieces.percent(percent)}</span>
	<span class="sr-only">{said}</span>
</span>

<style>
	.voices {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		white-space: nowrap;
	}

	.bar {
		width: 3.5rem;
		height: 6px;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--danger) 35%, transparent);
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--ok);
	}

	/* As wide as "99 %", so the bars of the list line up. */
	.percent {
		min-width: 2.25rem;
		color: var(--text);
		font-size: var(--text-xs);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
</style>
