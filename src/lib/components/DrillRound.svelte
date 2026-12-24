<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { FLUENT_MS, kindOf, questionFor, type Question } from '#lib/practice/drills/decks.ts';
	import { profile, type ProfileId } from '#lib/practice/drills/instruments.ts';
	import { NoteJudge, type Verdict } from '#lib/practice/drills/judge.ts';
	import { countInBeats } from '#lib/practice/drills/meters.ts';
	import type { DrillSettings } from '#lib/practice/drills/progress.ts';
	import { beatMs } from '#lib/practice/drills/rhythm.ts';
	import { droneMidi, scaleTempo } from '#lib/practice/drills/scales.ts';
	import { isMastered, type States } from '#lib/practice/drills/scheduler.ts';
	import { listenToPitch, micWasOn, playBar, rememberedA4, startChord, startDrone, tapTime, type MicProblem } from '#lib/practice/drills/sound.ts';
	import type { Clef } from '#lib/practice/drills/theory.ts';
	import { choiceFeedback, choicesOf, isChoosable, type Choice } from '#lib/practice/round/choices.ts';
	import { heardFeedback, scaleFeedback, skippedFeedback, tuneFeedback, type Feedback } from '#lib/practice/round/feedback.ts';
	import { autoNextMs, isHeard, PAUSE_MS, READ_MS, replaysAfter, soundMs } from '#lib/practice/round/pace.ts';
	import { frequencyOf as frequencyAt, playQuestion } from '#lib/practice/round/question-sound.ts';
	import { roundKey } from '#lib/practice/round/round-keys.ts';
	import { ScaleTake } from '#lib/practice/round/scale-take.svelte.ts';
	import { RoundTally } from '#lib/practice/round/tally.svelte.ts';
	import { TapRound } from '#lib/practice/round/tap-round.svelte.ts';
	import ListenPanel from './drill-round/ListenPanel.svelte';
	import RoundChoices from './drill-round/RoundChoices.svelte';
	import RoundDone from './drill-round/RoundDone.svelte';
	import RoundFeedback from './drill-round/RoundFeedback.svelte';
	import RoundPrompt from './drill-round/RoundPrompt.svelte';
	import ScalePanel from './drill-round/ScalePanel.svelte';
	import TapPanel from './drill-round/TapPanel.svelte';
	import type { Shown } from './drill-round/types.ts';

	/**
	 * One round of a drill (#300, #315): twenty questions picked by the scheduler, each answered
	 * with a tap, a key or by playing it. Right answers move on by themselves, so a fluent player
	 * keeps a quick pace; wrong ones wait, so the feedback can be read. Key signatures and
	 * intervals are shown in any of `clefs`, so a new clef turns up between familiar ones.
	 *
	 * The rules live in `#lib/practice/round` (#357): which question comes next and the tally
	 * (tally), the answers to pick from (choices), what an answer gets said (feedback), the taps
	 * (tap-round) into the bar playing (bar-clock), a scale's take (scale-take), what a question
	 * sounds like (question-sound), the keys (round-keys) and the pace (pace). What's on screen is
	 * in `drill-round/`. This file leads through the round and holds the microphone.
	 */
	let {
		order,
		clefs,
		instrument,
		states,
		sound: withSound,
		title,
		tapOffset,
		settings,
		test,
		progress,
		onanswer,
		oncalibrate,
		onsetting,
		onfinish,
		length,
		tryNote,
		ontry,
		onexit
	}: {
		order: string[];
		clefs: Clef[];
		instrument: ProfileId;
		states: States;
		sound: boolean;
		title: string;
		/** Milliseconds from a click to the member's tap on this device; undefined until measured. */
		tapOffset: number | undefined;
		/** `measure`: what counts for fluency when it isn't the time to answer (a rhythm's mean deviation). */
		onanswer: (id: string, correct: boolean, ms: number, measure?: number) => void;
		oncalibrate: (offset: number) => void;
		/** The scale options: drone, metronome, cents shown or kept back. */
		settings: DrillSettings;
		onsetting: (change: Partial<DrillSettings>) => void;
		/**
		 * The placement test (#300): its next question instead of the scheduler's (null when it's
		 * over), how far through it is, and what to do at the end instead of the round's summary.
		 */
		test?: () => string | null;
		progress?: number;
		onfinish?: () => void;
		/** Questions in the round, instead of the usual; the daily round's steps are shorter. */
		length?: number;
		/**
		 * A note just beyond the player's range (see reach.ts), tried once in the round, as its
		 * third question; whether it came goes to `ontry`, not into the round's score.
		 */
		tryNote?: { id: string; name: string } | null;
		ontry?: (reached: boolean) => void;
		onexit: () => void;
	} = $props();

	const tx = t.drills;
	const a4 = rememberedA4();
	const tally = new RoundTally(() => ({ order, states, length, test, tryNote }));
	const tapping = new TapRound({
		offset: () => tapOffset,
		answered: () => !!feedback,
		onanswer: answer,
		oncalibrate: (offset) => {
			oncalibrate(offset);
			shownAt = performance.now();
		}
	});
	const clock = tapping.clock;
	const scale = new ScaleTake(a4);

	let question = $state<Question | null>(null);
	let isNew = $state(false);
	/** The question is the try at a new note. */
	let trying = $state(false);
	let shownAt = 0;
	let feedback = $state<Shown | null>(null);
	let chosen = $state<Choice | null>(null);
	let autoNext: ReturnType<typeof setTimeout> | undefined;
	/**
	 * "Automatisch weiter" (on unless turned off): every answer goes on by itself, and the
	 * microphone comes back on for the next question or take once it was on (see pace.ts).
	 */
	const auto = $derived(settings.autoAdvance !== false);
	/** How long until it goes on by itself, for the bar under "Weiter"; null while it waits. */
	let autoWait = $state<number | null>(null);
	/** Counts each wait, so the bar starts again from full. */
	let waits = $state(0);
	/** A scale's take, started by itself a moment after it's shown. */
	let autoTake: ReturnType<typeof setTimeout> | undefined;

	function goOnIn(wait: number) {
		clearTimeout(autoNext);
		autoNext = setTimeout(next, wait);
		autoWait = wait;
		waits++;
	}

	function setAuto(on: boolean) {
		onsetting({ autoAdvance: on });
		if (on) return;
		clearTimeout(autoNext);
		clearTimeout(autoTake);
		autoWait = null;
	}

	// "Play the note": the microphone stays on for the round once started.
	let stopMic: (() => void) | null = null;
	let listening = $state(false);
	let micStarting = false;
	let micProblem = $state<MicProblem | null>(null);
	let judge: NoteJudge | null = null;
	/** The note the microphone hears now, kept so the next question's judge knows it's left over. */
	let sounding: number | null = null;

	let stopDrone: (() => void) | null = null;
	const drone = $derived(settings.drone ?? 'tonic');
	// Tuning into a chord: the chord held, and the note's cents from pure as it's played.
	let stopChord: (() => void) | null = null;
	let liveCents = $state<number | null>(null);

	const frequencyOf = (midi: number) => frequencyAt(midi, a4);
	const instrumentName = $derived(tx.instruments[instrument]);
	function sound(q: Question) {
		if (q.kind === 'rhythm') tapping.hear(q);
		else playQuestion(q, a4);
	}

	function next() {
		clearTimeout(autoNext);
		clearTimeout(autoTake);
		autoWait = null;
		feedback = null;
		chosen = null;
		tapping.clear();
		stopTake();
		scale.clear();
		holdChord(null);
		liveCents = null;
		const pick = tally.pick();
		const asked = pick && questionFor(pick.id, clefs[Math.floor(Math.random() * clefs.length)]);
		trying = !!pick?.trying;
		if (!pick || !asked) {
			finish();
			return;
		}
		tally.shown(pick);
		question = asked;
		isNew = pick.isNew;
		shownAt = performance.now();
		judge =
			asked.kind === 'play'
				? new NoteJudge(asked.midi, { a4, carried: sounding })
				: asked.kind === 'tune'
					? // Held a while, as tuning takes a moment of listening; a wrong note needs holding too.
						new NoteJudge(asked.tune.targetMidi, { a4, holdMs: 1600, wrongMs: 1000, carried: sounding })
					: null;
		// With the microphone already on, the next chord sounds straight away.
		if (asked.kind === 'tune' && listening) holdChord(asked);
		// Sound before symbol: an interval is heard first, and its notes shown only after the answer.
		if (isHeard(asked)) sound(asked);
		if (asked.kind === 'pulse' || asked.kind === 'rhythm') tapping.prepare(asked, states[asked.id]?.box);
		// The microphone back on by itself once it was on; a scale after a moment to look at it.
		if (auto && micWasOn()) {
			if ((asked.kind === 'play' || asked.kind === 'tune') && !listening) startListening();
			else if (asked.kind === 'scale') autoTake = setTimeout(startTake, 1500);
		}
	}

	function finish() {
		if (onfinish) {
			onfinish();
			return;
		}
		tally.finish();
		question = null;
		stopListening();
		clock.stop();
		stopTake();
		holdChord(null);
	}

	/** The chord for a tuning question, held in just intonation from its root; null to let it go. */
	function holdChord(q: Extract<Question, { kind: 'tune' }> | null) {
		stopChord?.();
		stopChord = q ? startChord(q.tune.held.map((ratio) => frequencyOf(q.tune.rootMidi) * ratio)) : null;
	}

	/** The chord's notes, which the microphone may hear through the speaker: not the player's. */
	const chordHeard = (q: Extract<Question, { kind: 'tune' }>, midi: number) =>
		q.tune.held.some((ratio) => (((midi - q.tune.rootMidi - Math.round(12 * Math.log2(ratio))) % 12) + 12) % 12 === 0);

	function answer({ correct, text, tip, measure, heard }: Feedback) {
		if (!question || feedback) return;
		if (trying && tryNote) {
			ontry?.(correct);
			// Not yet: a kind word, the note to hear, and no mark against the round.
			if (!correct) {
				judge = null;
				feedback = { correct: false, text: tx.reach.notYet(tryNote.name), tip: tx.reach.notYetTip, gentle: true };
				if (withSound) sound(question);
				if (auto) goOnIn(READ_MS.wrong + 1000);
				return;
			}
			text = tx.reach.reached(tryNote.name);
		}
		const ms = performance.now() - shownAt;
		const fluent = (measure ?? ms) <= FLUENT_MS[kindOf(question.id)];
		tally.record(correct, isNew, measure === undefined ? ms : undefined, heard);
		onanswer(question.id, correct, ms, measure);
		judge = null;
		feedback = { correct, text: correct ? text || (fluent ? tx.right : tx.rightSlow) : text, tip };
		const replayed = replaysAfter(question, correct, withSound, settings.replay !== false);
		if (replayed) sound(question);
		// A wrong rhythm is played as it goes: its count-in and bar.
		const sounding = replayed && question.kind === 'rhythm' ? (countInBeats(question.meter) + question.meter) * beatMs(tapping.bpm) : undefined;
		const wait = autoNextMs(question, correct, { trying, isNew, replayed, auto, sounding });
		if (wait !== null) goOnIn(wait);
	}

	const scaleTempoNow = $derived(question?.kind === 'scale' ? scaleTempo(states[question.id]?.box) : 60);

	/** Notes probably the drone through the speaker, not the player: its pitch class. */
	const droneHeard = (q: Extract<Question, { kind: 'scale' }>) => {
		const pitchClass = droneMidi(q.item.midis[0]) % 12;
		return (midi: number) => drone !== 'off' && ((midi % 12) + 12) % 12 === pitchClass;
	};

	/** Microphone on, the drone and (if wanted) a count-in with the metronome, then play. */
	async function startTake() {
		clearTimeout(autoTake);
		if (question?.kind !== 'scale' || feedback || scale.take !== 'idle') return;
		const q = question;
		scale.clear();
		micProblem = null;
		try {
			stopMic = await listenToPitch((frequency, time) => {
				if (scale.reading(frequency, time)) finishTake();
			});
		} catch (problem) {
			micProblem = problem as MicProblem;
			return;
		}
		listening = true;
		if (drone !== 'off') stopDrone = startDrone(frequencyOf(droneMidi(q.item.midis[0])), drone === 'fifth');
		scale.begin(q.item.midis, droneHeard(q), performance.now());
		if (!settings.click) return;
		const bpm = scaleTempoNow;
		scale.countIn();
		const played = await playBar({ bpm, countIn: 4, beats: q.item.midis.length + 1 });
		if (!played || !scale.counting) {
			played?.stop();
			if (!played) scale.take = 'playing';
			scale.listenFrom(performance.now());
			return;
		}
		// What's played before the count-in ends is the player getting ready.
		scale.listenFrom(played.start - beatMs(bpm) / 2, played.start);
		clock.follow(played, beatMs(bpm), 4, 0, () => {
			if (scale.counting) scale.take = 'playing';
			clock.beat = null;
		});
	}

	function stopTake() {
		stopDrone?.();
		stopDrone = null;
		if (scale.take !== 'idle') stopListening();
		scale.stop();
	}

	function finishTake() {
		if (scale.take === 'idle') return;
		stopTake();
		clock.stop();
		answer(scaleFeedback(scale.verdict()));
	}

	/** One of the answers offered, or null for "don't know". */
	function choose(choice: Choice | null) {
		if (!question || !isChoosable(question) || feedback) return;
		chosen = choice;
		answer(choiceFeedback(question, choice, instrumentName));
	}

	function heard(q: Question | null, verdict: Verdict) {
		if (q?.kind === 'tune') holdChord(null);
		answer(q?.kind === 'tune' ? tuneFeedback(q, verdict) : heardFeedback(verdict));
	}

	async function startListening() {
		if (micStarting) return;
		micStarting = true;
		micProblem = null;
		try {
			stopMic = await listenToPitch((frequency, time) => {
				const q = question;
				if (q?.kind === 'tune' && frequency) {
					const semitones = 69 + 12 * Math.log2(frequency / a4);
					const midi = Math.round(semitones);
					// The held chord through the speaker isn't the player.
					if (chordHeard(q, midi) && midi !== q.tune.targetMidi) return;
					if (midi === q.tune.targetMidi && !feedback) liveCents = Math.round((semitones - midi) * 100 - q.tune.pure);
				}
				sounding = frequency ? Math.round(69 + 12 * Math.log2(frequency / a4)) : null;
				const verdict = judge?.push(frequency, time);
				if (verdict) heard(q, verdict);
			});
			if (question?.kind === 'tune') holdChord(question);
			listening = true;
			shownAt = performance.now();
		} catch (problem) {
			micProblem = problem as MicProblem;
		} finally {
			micStarting = false;
		}
	}

	function stopListening() {
		stopMic?.();
		stopMic = null;
		listening = false;
	}

	function skip() {
		if (!question || feedback) return;
		if (isChoosable(question)) choose(null);
		else {
			if (question.kind === 'scale') stopTake();
			if (question.kind === 'tune') holdChord(null);
			clock.stop();
			answer(skippedFeedback(question));
		}
	}

	/** "Dreiklang anhören", "Ton anhören", or just "Anhören" for what is more than a note. */
	const replayLabel = (q: Question) => (q.kind === 'keys' || q.kind === 'tune' ? tx.replayChord : q.kind === 'notes' || q.kind === 'play' || q.kind === 'trans' ? tx.replay : tx.listen);

	/** Heard again after the answer: the round waits for it before going on. */
	function replayAnswer() {
		if (!question) return;
		sound(question);
		if (autoWait !== null) goOnIn(Math.max(autoWait, (isHeard(question) ? soundMs(question) : 1200) + PAUSE_MS));
	}

	function onkeydown(event: KeyboardEvent) {
		const key = roundKey(event, { question, answered: !!feedback, finished: tally.finished, idle: clock.phase === 'idle', calibrating: tapping.calibrating, letterKeys: tx.letterKeys });
		if (!key) return;
		if (key.do === 'hold' || key.do === 'tap' || key.do === 'start' || key.do === 'next') event.preventDefault();
		if (key.do === 'tap') clock.tap(tapTime(event.timeStamp, performance.now()));
		else if (key.do === 'start') {
			if (question?.kind === 'pulse') tapping.tapPulse(question);
			else if (question?.kind === 'rhythm') tapping.tapRhythm(question);
		} else if (key.do === 'next') next();
		else if (key.do === 'letter') choose(key.step);
		else if (key.do === 'option' && question && isChoosable(question)) choose(choicesOf(question).options[key.index].value);
	}

	const masteredNow = $derived(order.filter((id) => isMastered(states[id], FLUENT_MS[kindOf(id)])).length);
	const transposes = $derived(profile(instrument).transposition !== 0);

	next();
	$effect(() => () => {
		clearTimeout(autoNext);
		clearTimeout(autoTake);
		stopListening();
		clock.stop();
	});
</script>

<svelte:window {onkeydown} />

<section class="round ui-card" aria-labelledby="round-title">
	<header class="top">
		<h2 id="round-title">{title}</h2>
		{#if !tally.finished && !test}<span class="count" aria-label="{tally.count} / {tally.length}">{tx.question(tally.count, tally.length)}</span>{/if}
		{#if !tally.finished}
			<label class="check auto" title={tx.autoAdvanceHint}>
				<input type="checkbox" checked={auto} onchange={(event) => setAuto(event.currentTarget.checked)} />
				{tx.autoAdvance}
			</label>
		{/if}
		<button type="button" class="btn ghost small" onclick={onexit}>{tally.finished ? tx.back : tx.stop}</button>
	</header>
	{#if !tally.finished}
		<div class="bar" aria-hidden="true"><span style:width="{(test ? (progress ?? 0) : tally.count / tally.length) * 100}%"></span></div>
	{/if}

	{#if question}
		<RoundPrompt {question} {feedback} {isNew} {trying} {instrumentName} {tapping} {scale} hideCents={!!settings.hideCents} onlisten={() => question && sound(question)} />

		{#if isChoosable(question)}
			<RoundChoices {question} {chosen} answered={!!feedback} onchoose={choose} />
		{:else if question.kind === 'scale'}
			<ScalePanel
				item={question.item}
				tempo={scaleTempoNow}
				{transposes}
				{scale}
				{clock}
				answered={!!feedback}
				{settings}
				problem={micProblem}
				{onsetting}
				onstart={startTake}
				ondone={finishTake}
			/>
		{:else if question.kind === 'rhythm' || question.kind === 'pulse'}
			<TapPanel {question} {tapping} answered={!!feedback} {settings} {onsetting} />
		{:else}
			<ListenPanel {question} {transposes} {listening} answered={!!feedback} cents={liveCents} problem={micProblem} onstart={startListening} />
		{/if}

		<RoundFeedback {feedback} replay={replayLabel(question)} {autoWait} {waits} onreplay={replayAnswer} onnext={next}>
			{#if !tapping.calibrating && scale.take === 'idle'}
				<button type="button" class="btn ghost small" onclick={skip}>{trying ? tx.reach.notNow : tx.skip}</button>
				{#if withSound && isHeard(question)}
					<label class="check">
						<input type="checkbox" checked={settings.replay !== false} onchange={(event) => onsetting({ replay: event.currentTarget.checked })} />
						{tx.replayAfter}
					</label>
				{/if}
			{/if}
		</RoundFeedback>
	{:else if tally.finished}
		<RoundDone
			{tally}
			mastered={masteredNow}
			items={order.length}
			{onexit}
			onagain={() => {
				tally.restart();
				next();
			}}
		/>
	{/if}
	{#if question?.kind === 'notes'}<p class="hint keys">{tx.keyboard}</p>{/if}
	{#if (question?.kind === 'rhythm' || question?.kind === 'pulse') && !tapping.calibrating}
		<p class="hint keys">
			{tx.keyboardRhythm}
			{#if tapOffset !== undefined && clock.phase === 'idle' && !feedback}
				· <button type="button" class="link" onclick={() => (tapping.calibrating = true)}>{tx.recalibrate}</button>
			{/if}
		</p>
	{/if}
</section>

<style>
	.round {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.top h2 {
		flex: 1;
		font-size: var(--text-lg);
	}

	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		font-size: var(--text-sm);
	}

	.check.auto {
		min-height: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.count {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.bar {
		height: 4px;
		margin-top: calc(-1 * var(--space-2));
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--accent);
		transition: width 0.3s;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.hint.keys {
		text-align: center;
		font-size: var(--text-2xs);
	}

	@media (pointer: coarse) {
		.hint.keys {
			display: none;
		}
	}
</style>
