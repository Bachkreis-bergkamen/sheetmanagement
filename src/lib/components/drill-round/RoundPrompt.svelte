<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import type { Question } from '#lib/practice/drills/decks.ts';
	import { markedTempo } from '#lib/practice/drills/meters.ts';
	import { PULSE } from '#lib/practice/drills/rhythm.ts';
	import { isMinor, scaleRows } from '#lib/practice/drills/scales.ts';
	import { partLabel } from '#lib/practice/round/choices.ts';
	import { keyLabel, noteName } from '#lib/practice/round/feedback.ts';
	import { scaleCaptions, scaleMarks, type ScaleTake } from '#lib/practice/round/scale-take.svelte.ts';
	import type { TapRound } from '#lib/practice/round/tap-round.svelte.ts';
	import DrillStaff from '../DrillStaff.svelte';
	import Icon from '../Icon.svelte';
	import RhythmStaff from '../RhythmStaff.svelte';
	import TempoMark from '../staff/TempoMark.svelte';
	import PulseChart from './PulseChart.svelte';
	import type { Shown } from './types.ts';

	/** What a round asks: the question in words, and the notes, rhythm or sound it is about. */
	let {
		question,
		feedback,
		isNew,
		trying,
		instrumentName,
		tapping,
		scale,
		hideCents,
		onlisten
	}: {
		question: Question;
		/** What was said to the answer; null before it. */
		feedback: Shown | null;
		isNew: boolean;
		/** The question is the try at a new note. */
		trying: boolean;
		instrumentName: string;
		tapping: TapRound;
		scale: ScaleTake;
		/** A scale's cents are kept back until it's over. */
		hideCents: boolean;
		onlisten: () => void;
	} = $props();

	const tx = t.drills;
	/** The scale's name: "G-Dur-Tonleiter", "a-Moll harmonisch", "D-Dur-Dreiklang". */
	const scaleName = (q: Extract<Question, { kind: 'scale' }>) => tx.scaleName(keyLabel(q.item.fifths, isMinor(q.item.type) ? 'minor' : 'major'), q.item.type, q.item.octaves);
	/** Each note's colour on the staff, and the captions under them after the take. */
	const marks = $derived(scaleMarks(scale.marks, !!feedback, !!feedback || !hideCents));
	const captions = $derived(feedback ? scaleCaptions(scale.marks) : []);
</script>

{#snippet listen()}
	<button type="button" class="listen" onclick={onlisten}><Icon name="headphones" size={36} /><span>{tx.listen}</span></button>
{/snippet}

<div class="prompt">
	<p class="ask">
		{#if trying}<span class="new">{tx.reach.tag}</span>
		{:else if isNew && !tapping.calibrating}<span class="new">{tx.new}</span>{/if}
		{#if question.kind === 'notes'}{tx.whichNote}
		{:else if question.kind === 'keys'}{tx.whichKey(question.mode)}
		{:else if question.kind === 'ear'}{tx.whichInterval(question.harmonic)}
		{:else if question.kind === 'chord'}{tx.whichChord}
		{:else if question.kind === 'dict'}{tx.whichMelody}
		{:else if question.kind === 'trans'}{tx.transQuestion(partLabel(question))}
		{:else if question.kind === 'rhythm'}{tapping.calibrating ? tx.calibrateTitle : tx.tapThis}
		{:else if question.kind === 'pulse'}{tapping.calibrating ? tx.calibrateTitle : tx.pulseAsk(question.silent)}
		{:else if question.kind === 'scale'}{scaleName(question)}
		{:else if question.kind === 'tune'}{tx.tuneAsk(tx.tuneRoles[question.tune.role])}
		{:else}{trying ? tx.reach.ask : tx.playThis}{/if}
	</p>
	{#if question.kind === 'tune'}
		{@const held = question.tune.heldPitches}
		<DrillStaff
			clef={question.clef}
			notes={[...held, question.tune.target]}
			together
			marks={[...held.map(() => null), feedback ? (feedback.correct ? 'right' : 'wrong') : 'now']}
			label={tx.tuneAsk(tx.tuneRoles[question.tune.role])}
		/>
	{:else if question.kind === 'scale'}
		<!-- Over more octaves a staff per two octaves' run, each in the clef it reads best in. -->
		{@const rows = scaleRows(question.item)}
		{#each rows as row, i (i)}
			<DrillStaff
				clef={row.clef}
				fifths={question.item.fifths}
				notes={question.item.pitches.slice(row.from, row.to)}
				marks={marks.slice(row.from, row.to)}
				captions={captions.slice(row.from, row.to)}
				spacing={28}
				label={rows.length > 1 ? `${scaleName(question)} (${i + 1}/${rows.length})` : scaleName(question)}
			/>
		{/each}
		<p class="hint">{tx.upAndDown(question.item.octaves)}</p>
	{:else if question.kind === 'pulse'}
		{#if tapping.calibrating}
			<p class="hint calibrate">{tx.calibrateLead}</p>
		{:else}
			<p class="tempo-big"><TempoMark bpm={question.bpm} /></p>
			<p class="hint calibrate">{tx.pulseLead(PULSE.heard, question.silent)}</p>
			{#if tapping.pulse}<PulseChart result={tapping.pulse} bpm={question.bpm} label={feedback?.text ?? ''} />{/if}
		{/if}
	{:else if question.kind === 'rhythm'}
		{#if tapping.calibrating}
			<p class="hint calibrate">{tx.calibrateLead}</p>
		{:else}
			<RhythmStaff pattern={question.pattern} meter={question.meter} marks={tapping.marks} taps={tapping.taps} label={tx.tapThis} />
			<p class="hint"><TempoMark bpm={markedTempo(tapping.bpm, question.meter)} unit={question.meter === 6 ? 'dotted' : 'quarter'} /></p>
		{/if}
	{:else if question.kind === 'keys'}
		<DrillStaff clef={question.clef} fifths={question.fifths} label={tx.whichKey(question.mode)} />
	{:else if question.kind === 'ear'}
		{#if feedback}
			<DrillStaff clef={question.clef} notes={[question.low, question.high]} together={question.harmonic} label={tx.intervals[question.semitones]} />
		{:else}
			{@render listen()}
		{/if}
	{:else if question.kind === 'dict'}
		{@render listen()}
	{:else if question.kind === 'chord'}
		{#if feedback}
			<DrillStaff clef={question.clef} notes={question.pitches} together label={tx.chordQualities[question.quality]} />
		{:else}
			{@render listen()}
		{/if}
	{:else}
		{#if question.kind === 'trans'}<p class="part">{partLabel(question) ?? instrumentName}</p>{/if}
		<DrillStaff
			clef={question.clef}
			notes={[question.pitch]}
			state={feedback && !feedback.gentle ? (feedback.correct ? 'right' : 'wrong') : null}
			label={feedback ? noteName(question.pitch.step, question.pitch.alter) : tx.whichNote}
		/>
	{/if}
</div>

<style>
	.prompt {
		display: grid;
		gap: var(--space-2);
		justify-items: center;
	}

	.ask {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.new {
		padding: 1px var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-2xs);
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.part {
		padding: 2px var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-pill);
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.listen {
		display: grid;
		justify-items: center;
		gap: var(--space-2);
		width: min(100%, 220px);
		padding: var(--space-5) var(--space-4);
		border: 1px dashed var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface-2);
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.tempo-big {
		font-size: var(--text-lg);
	}

	.calibrate {
		max-width: 420px;
		text-align: center;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}
</style>
