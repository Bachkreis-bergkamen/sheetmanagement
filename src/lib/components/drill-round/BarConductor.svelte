<script lang="ts">
	import type { DrillSettings } from '#lib/practice/drills/progress.ts';
	import type { DrillMeter } from '#lib/practice/drills/meters.ts';
	import type { BarClock } from '#lib/practice/round/bar-clock.svelte.ts';
	import Conductor from '../Conductor.svelte';

	/**
	 * Who beats time (#368) for the bar playing: J. S. Bach unless the member chose the figure
	 * alone or nobody. It rests while the metronome is quiet.
	 */
	let { clock, meter, counting, style }: { clock: BarClock; meter: DrillMeter; counting: boolean; style: NonNullable<DrillSettings['conductor']> } = $props();
</script>

{#if style !== 'off'}
	<Conductor {meter} start={clock.beat !== null && clock.conduct ? clock.conduct.start : null} beatMs={clock.conduct?.ms ?? 600} {counting} bach={style === 'bach'} />
{/if}
