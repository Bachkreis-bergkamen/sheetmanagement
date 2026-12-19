<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { instrumentLabel } from '#lib/music/instrument-label.ts';
	import { voiceText, type ScoredVoice } from '#lib/music/instrumentation.ts';
	import SeatingChart from './SeatingChart.svelte';
	import { sectionsFromBesetzung, type SeatingOverrides } from '#lib/music/seating.ts';

	/**
	 * A piece's Besetzung (#249) as a seating plan, laid out from the sections it needs rather
	 * than drawn: the conductor in front, the players on half rings around them, each family in
	 * its usual place, as many chairs as an orchestra of that size has (estimated where the
	 * Besetzung doesn't say), labelled the way scores abbreviate. A section without a part to
	 * play from is ringed in the warning colour and named underneath, and so is the score.
	 */
	let {
		voices,
		missing,
		score,
		soloists = [],
		counts,
		overrides = config.seating?.overrides
	}: {
		voices: ScoredVoice[];
		missing: ScoredVoice[];
		score: boolean;
		soloists?: string[];
		/** Players per section where the estimate isn't right, by section id ("Geige:1") or instrument. */
		counts?: Record<string, number>;
		/** A concert's or the orchestra's own spots for sections. */
		overrides?: SeatingOverrides;
	} = $props();

	const lacking = $derived(new Set(missing.map((voice) => voice.instrument)));
	const families = new Map(config.instruments.map((instrument) => [instrument.name, instrument.family]));
	const abbr = (name: string) => t.seating.abbr[name] ?? instrumentLabel(name).slice(0, 3);

	const sections = $derived(
		sectionsFromBesetzung({
			voices,
			missing,
			soloists,
			counts,
			familyOf: (name) => families.get(name),
			abbr,
			title: voiceText,
			soloLabel: t.seating.solo
		}).map((section) => ({
			...section,
			// A chair without a part says so on hover.
			title: section.warn && !section.chairs ? `${section.title} (${t.seating.noPart})` : section.title,
			chairs: section.chairs?.map((chair) => (chair.warn ? { ...chair, title: `${chair.title} (${t.seating.noPart})` } : chair))
		}))
	);
</script>

<!-- At most 24 pixels a seat: a small ensemble stays small, a full orchestra a picture beside the parts rather than the page. -->
<SeatingChart {sections} {overrides} most={24} conductor={{ title: `${t.seating.score}${score ? '' : ` (${t.seating.noPart})`}`, short: t.seating.scoreShort, warn: !score }}>
	<!-- For screen readers and for the record: the Besetzung as text. -->
	<ul class="sr-only">
		<li>{t.seating.score}{score ? '' : ` (${t.seating.noPart})`}</li>
		{#each voices as voice (voiceText(voice))}<li>{voiceText(voice)}{lacking.has(voice.instrument) ? ` (${t.seating.noPart})` : ''}</li>{/each}
	</ul>
	{#if missing.length || !score}
		<p class="missing"><span class="mark" aria-hidden="true"></span>{t.seating.missing([...(score ? [] : [t.seating.score]), ...missing.map(voiceText)].join(', '))}</p>
	{/if}
</SeatingChart>

<style>
	.missing {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.mark {
		flex: none;
		width: 12px;
		height: 12px;
		border: 2px solid var(--warn);
		border-radius: 50%;
	}
</style>
