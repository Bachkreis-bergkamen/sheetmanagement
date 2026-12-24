import type { Question } from '#lib/practice/drills/decks.ts';
import { barLength, beatLength, countInBeats } from '#lib/practice/drills/meters.ts';
import { beatMs, calibrate, CALIBRATION, firstSilent, judgePulse, judgeTaps, onsets, PULSE, pulseLoudness, tempoFor, toleranceFor, type PulseVerdict } from '#lib/practice/drills/rhythm.ts';
import { playBar } from '#lib/practice/drills/sound.ts';
import { BarClock } from './bar-clock.svelte.ts';
import { pulseFeedback, rhythmFeedback, type Feedback } from './feedback.ts';

type Rhythm = Extract<Question, { kind: 'rhythm' }>;
type Pulse = Extract<Question, { kind: 'pulse' }>;

interface TapRoundNeeds {
	/** Milliseconds from a click to the member's tap on this device; undefined until measured. */
	offset: () => number | undefined;
	/** The question on screen has its answer. */
	answered: () => boolean;
	onanswer: (feedback: Feedback) => void;
	oncalibrate: (offset: number) => void;
}

/**
 * The tapped questions of a drill round (DrillRound): a rhythm heard as an example or tapped,
 * the pulse kept through silence, and the device's delay measured before the first of them.
 * The bar itself, its beats and taps are the BarClock's.
 */
export class TapRound {
	readonly clock = new BarClock();
	/** The tempo of the rhythm or pulse. */
	bpm = $state(72);
	/** After an answer: each note right or wrong, and where the taps fell (sixteenths). */
	marks = $state<('right' | 'wrong' | null)[]>([]);
	taps = $state<number[]>([]);
	/** Keeping the pulse: how the silent beats went, for the chart. */
	pulse = $state<PulseVerdict | null>(null);
	/** Measuring the device's delay, before the first rhythm or when asked. */
	calibrating = $state(false);
	calibrationFailed = $state(false);
	/** How close a tap must be. */
	#tolerance = 150;
	/**
	 * The rhythm was played to the player before they tapped it (#371). It's played only when
	 * asked, as the aim is to read it at sight, and a right answer after it doesn't count in full.
	 */
	#heardFirst = false;
	#needs: TapRoundNeeds;
	#play: typeof playBar;

	constructor(needs: TapRoundNeeds, play: typeof playBar = playBar) {
		this.#needs = needs;
		this.#play = play;
	}

	/** Back to nothing tapped, for the next question. */
	clear() {
		this.clock.stop();
		this.marks = [];
		this.taps = [];
		this.pulse = null;
		this.calibrating = false;
		this.calibrationFailed = false;
		this.#heardFirst = false;
	}

	/** Tempo and tolerance for a question; `box` is how well the member knows a rhythm. */
	prepare(q: Rhythm | Pulse, box: number | undefined) {
		if (q.kind === 'pulse') this.bpm = q.bpm;
		else {
			this.bpm = tempoFor(box, q.meter);
			this.#tolerance = toleranceFor(box, beatMs(this.bpm));
		}
		this.calibrating = this.#needs.offset() === undefined;
	}

	/** The rhythm as it should sound, after a bar's count-in; before the answer only when asked. */
	async hear(q: Rhythm) {
		const { clock } = this;
		clock.begin('example');
		if (!this.#needs.answered()) this.#heardFirst = true;
		const length = beatMs(this.bpm);
		const countIn = countInBeats(q.meter);
		const played = await this.#play({ bpm: this.bpm, countIn, beats: q.meter, meter: q.meter, notes: onsets(q.events, length, q.meter) });
		if (!played || clock.phase !== 'example') {
			played?.stop();
			if (!played) clock.phase = 'idle';
			return;
		}
		clock.follow(played, length, countIn, q.meter, () => {
			clock.beat = null;
			clock.phase = 'idle';
		});
	}

	/** Count in a bar, then take the taps for one bar and judge them. */
	async tapRhythm(q: Rhythm) {
		if (this.#needs.answered()) return;
		const { clock } = this;
		clock.begin('count');
		const length = beatMs(this.bpm);
		const countIn = countInBeats(q.meter);
		const played = await this.#play({ bpm: this.bpm, countIn, beats: q.meter, meter: q.meter });
		if (!played) {
			clock.phase = 'idle';
			return;
		}
		if (clock.phase !== 'count') return played.stop();
		clock.hold(played);
		clock.at(played, -length / 2, () => {
			if (clock.phase === 'count') clock.phase = 'tap';
		});
		// Judged once the last note's window has passed.
		clock.follow(played, length, countIn, q.meter, () => this.#judgeRhythm(q, played.start), Math.min(this.#tolerance, length / 2) + 40);
	}

	#judgeRhythm(q: Rhythm, start: number) {
		const length = beatMs(this.bpm);
		// Taps along with the count-in don't count against the bar.
		const relative = this.#tapsFrom(start).filter((time) => time > -length / 2);
		const verdict = judgeTaps(onsets(q.events, length, q.meter), relative, this.#tolerance);
		this.clock.stop();
		this.marks = verdict.deviations.map((deviation) => (deviation === null ? 'wrong' : 'right'));
		this.taps = relative.map((time) => (time / length) * beatLength(q.meter)).filter((at) => at >= -1 && at <= barLength(q.meter) + 0.5);
		this.#needs.onanswer(rhythmFeedback(verdict, relative.length, this.#heardFirst));
	}

	/** The taps from the bar's start, less this device's delay. */
	#tapsFrom(start: number) {
		return this.clock.taps.map((time) => time - start - (this.#needs.offset() ?? 0));
	}

	/**
	 * Keeping the pulse: a count-in, two bars with the metronome, a bar in which it fades, then
	 * bars alone; one click comes back at the end. The beats light up only while they're heard.
	 */
	async tapPulse(q: Pulse) {
		if (this.#needs.answered()) return;
		const { clock } = this;
		clock.begin('count');
		const length = beatMs(q.bpm);
		const beats = firstSilent() + q.silent * 4 + 1;
		const played = await this.#play({ bpm: q.bpm, countIn: 4, beats, loudness: (i) => pulseLoudness(i, q.silent) });
		if (!played) {
			clock.phase = 'idle';
			return;
		}
		if (clock.phase !== 'count') return played.stop();
		clock.hold(played);
		clock.conductFrom(played, 4, length);
		for (let i = -4; i < beats; i++) {
			const heard = pulseLoudness(i + 4, q.silent) >= 0.25;
			clock.at(played, i * length, () => (clock.beat = heard ? i : null));
		}
		clock.at(played, -length / 2, () => clock.phase === 'count' && (clock.phase = 'tap'));
		clock.at(played, (PULSE.heard * 4 + 2) * length, () => clock.phase === 'tap' && (clock.phase = 'alone'));
		// Judged half a beat after the click that comes back.
		clock.at(played, (beats - 1) * length + length / 2, () => {
			const verdict = judgePulse(q.bpm, q.silent, this.#tapsFrom(played.start));
			clock.stop();
			this.pulse = verdict;
			this.#needs.onanswer(pulseFeedback(verdict));
		});
	}

	/** Eight taps along with clicks, to learn this device's delay. */
	async calibrate() {
		const { clock } = this;
		this.calibrationFailed = false;
		clock.begin('calibrate');
		const played = await this.#play({ bpm: CALIBRATION.bpm, countIn: 4, beats: CALIBRATION.beats });
		if (!played) {
			clock.phase = 'idle';
			return;
		}
		const length = beatMs(CALIBRATION.bpm);
		clock.follow(
			played,
			length,
			4,
			CALIBRATION.beats,
			() => {
				const clicks = Array.from({ length: CALIBRATION.beats }, (_, i) => i * length);
				const offset = calibrate(clicks, clock.taps.map((time) => time - played.start));
				clock.stop();
				if (offset === null) {
					this.calibrationFailed = true;
					return;
				}
				this.#needs.oncalibrate(offset);
				this.calibrating = false;
			},
			length / 2
		);
	}
}
