<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { Question } from '#lib/practice/drills/decks.ts';
	import type { DrillSettings } from '#lib/practice/drills/progress.ts';
	import { tapTime } from '#lib/practice/drills/sound.ts';
	import type { TapRound } from '#lib/practice/round/tap-round.svelte.ts';
	import BarConductor from './BarConductor.svelte';

	/** A rhythm or the pulse to tap, or the device's delay to measure first: the conductor, the pad and the start. */
	let {
		question,
		tapping,
		answered,
		settings,
		onsetting
	}: {
		question: Extract<Question, { kind: 'rhythm' | 'pulse' }>;
		tapping: TapRound;
		answered: boolean;
		settings: DrillSettings;
		onsetting: (change: Partial<DrillSettings>) => void;
	} = $props();

	const tx = t.drills;
	const clock = $derived(tapping.clock);
	const conductor = $derived(settings.conductor ?? 'bach');
	const pulse = $derived(question.kind === 'pulse');
	const meter = $derived(question.kind === 'rhythm' && clock.phase !== 'calibrate' ? question.meter : 4);
	// Counted within the bar, as the count-in is one bar of the meter: 1 2 1 2 for 2/4 too.
	const counted = $derived(clock.beat !== null && clock.beat < 0 ? ((clock.beat + 4 * meter) % meter) + 1 : '');
</script>

<div class="tapping">
	<BarConductor {clock} {meter} counting={clock.beat !== null && clock.beat < 0} style={conductor} />
	<p class="status" role="status">
		{#if clock.phase === 'example'}{tx.example}
		{:else if clock.phase === 'count'}{tx.countIn} {counted}
		{:else if clock.phase === 'tap'}{pulse ? tx.tapAlong : tx.tapNow}
		{:else if clock.phase === 'alone'}{tx.keepPulse}
		{:else if clock.phase === 'calibrate'}{clock.beat !== null && clock.beat < 0 ? `${tx.countIn} ${counted}` : tx.calibrateNow}
		{:else if tapping.calibrationFailed}{tx.calibrateFailed}{/if}
	</p>
	{#if clock.tapping}
		<button
			type="button"
			class="pad"
			class:hit={clock.tapped % 2 === 1}
			onpointerdown={(event) => {
				event.preventDefault();
				clock.tap(tapTime(event.timeStamp, performance.now()));
			}}>{tx.tapPad}</button
		>
	{:else if !answered}
		<div class="row">
			{#if tapping.calibrating}
				<button type="button" class="btn" onclick={() => tapping.calibrate()}>{tx.calibrateStart}</button>
			{:else if question.kind === 'pulse'}
				<button type="button" class="btn" onclick={() => tapping.tapPulse(question)}>{tx.tapStart}</button>
			{:else}
				<button type="button" class="btn ghost" disabled={clock.phase === 'example'} onclick={() => tapping.hear(question)}>{tx.listen}</button>
				<button type="button" class="btn" onclick={() => tapping.tapRhythm(question)}>{tx.tapStart}</button>
			{/if}
		</div>
		{#if question.kind === 'rhythm' && !tapping.calibrating}<p class="hint">{tx.listenCosts}</p>{/if}
	{/if}
	{#if !answered && (clock.phase === 'idle' || clock.phase === 'example') && !tapping.calibrating}
		<label class="field small">
			{tx.conductor}
			<select value={conductor} onchange={(event) => onsetting({ conductor: event.currentTarget.value as DrillSettings['conductor'] })}>
				<option value="bach">{tx.conductorBach}</option>
				<option value="pattern">{tx.conductorPattern}</option>
				<option value="off">{tx.conductorOff}</option>
			</select>
		</label>
	{/if}
</div>

<style>
	.tapping {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
	}

	.status {
		min-height: 1.5em;
		color: var(--text-muted);
		font-weight: 600;
	}

	.pad {
		width: min(100%, 320px);
		min-height: 120px;
		border: 2px solid var(--accent);
		border-radius: var(--radius-l);
		background: var(--accent-soft);
		color: var(--accent);
		font: inherit;
		font-size: var(--text-lg);
		font-weight: 700;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		cursor: pointer;
	}

	.pad.hit {
		background: color-mix(in oklab, var(--accent) 30%, var(--surface));
	}

	.field.small {
		font-size: var(--text-sm);
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}
</style>
