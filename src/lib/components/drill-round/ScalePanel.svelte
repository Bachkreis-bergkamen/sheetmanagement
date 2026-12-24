<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { DrillSettings } from '#lib/practice/drills/progress.ts';
	import type { ScaleItem } from '#lib/practice/drills/scales.ts';
	import type { MicProblem } from '#lib/practice/drills/sound.ts';
	import type { BarClock } from '#lib/practice/round/bar-clock.svelte.ts';
	import { midiName } from '#lib/practice/round/feedback.ts';
	import type { ScaleTake } from '#lib/practice/round/scale-take.svelte.ts';
	import BarConductor from './BarConductor.svelte';
	import MicDot from './MicDot.svelte';
	import MicProblemNote from './MicProblemNote.svelte';

	/** A scale to play: its drone, metronome and cents to choose, then the count-in and what the microphone hears. */
	let {
		item,
		tempo,
		transposes,
		scale,
		clock,
		answered,
		settings,
		problem,
		onsetting,
		onstart,
		ondone
	}: {
		item: ScaleItem;
		/** The metronome's tempo for this scale. */
		tempo: number;
		/** The instrument sounds other than written, so the sounding first note is told too. */
		transposes: boolean;
		scale: ScaleTake;
		clock: BarClock;
		answered: boolean;
		settings: DrillSettings;
		problem: MicProblem | null;
		onsetting: (change: Partial<DrillSettings>) => void;
		onstart: () => void;
		ondone: () => void;
	} = $props();

	const tx = t.drills;
	const drone = $derived(settings.drone ?? 'tonic');
	const conductor = $derived(settings.conductor ?? 'bach');
</script>

<div class="play">
	{#if scale.take === 'idle' && !answered}
		<div class="options-row">
			<label class="field small">
				{tx.drone}
				<select value={drone} onchange={(event) => onsetting({ drone: event.currentTarget.value as DrillSettings['drone'] })}>
					<option value="off">{tx.droneOff}</option>
					<option value="tonic">{tx.droneTonic}</option>
					<option value="fifth">{tx.droneFifth}</option>
				</select>
			</label>
			<label class="check">
				<input type="checkbox" checked={!!settings.click} onchange={(event) => onsetting({ click: event.currentTarget.checked })} />
				{tx.click(tempo)}
			</label>
			<label class="check">
				<input type="checkbox" checked={!!settings.hideCents} onchange={(event) => onsetting({ hideCents: event.currentTarget.checked })} />
				{tx.hideCents}
			</label>
		</div>
		{#if transposes}<p class="hint">{tx.soundingScale(midiName(item.midis[0]))}</p>{/if}
		<button type="button" class="btn" onclick={onstart}><MicDot />{tx.micStart}</button>
		{#if drone !== 'off' || settings.click}<p class="hint">{tx.headphones}</p>{/if}
	{:else if scale.take !== 'idle'}
		{#if scale.take === 'count'}
			<BarConductor {clock} meter={4} counting style={conductor} />
			<p class="listening" role="status">{tx.countIn} {clock.beat !== null && clock.beat < 0 ? clock.beat + 5 : ''}</p>
		{:else}
			<p class="listening" role="status">
				<MicDot live />{tx.playingScale}
				{#if scale.heardNow}
					<span class="heard">{midiName(scale.heardNow.midi)}{#if !settings.hideCents}{' '}{scale.heardNow.cents > 0 ? '+' : ''}{scale.heardNow.cents} ct{/if}</span>
				{/if}
			</p>
		{/if}
		<button type="button" class="btn ghost small" onclick={ondone}>{tx.doneTake}</button>
	{/if}
	{#if problem}<MicProblemNote {problem} />{/if}
</div>

<style>
	.play {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
	}

	.options-row {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: center;
		gap: var(--space-2) var(--space-4);
	}

	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		font-size: var(--text-sm);
	}

	.field.small {
		font-size: var(--text-sm);
	}

	.listening {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-muted);
	}

	.heard {
		margin-left: var(--space-2);
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
