import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { questionFor, type Question } from '#lib/practice/drills/decks.ts';
import { beatMs, CALIBRATION } from '#lib/practice/drills/rhythm.ts';
import type { PlayedBar } from '#lib/practice/drills/sound.ts';
import type { Feedback } from './feedback.ts';
import { TapRound } from './tap-round.svelte.ts';

/** Time stands under the fake timers; a bar starts after its count-in, as `playBar` says it does. */
beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => vi.useRealTimers());

const rhythm = questionFor('rhythm:4-4-r4-4', 'treble') as Extract<Question, { kind: 'rhythm' }>;
const pulse = questionFor('pulse:90:2', 'treble') as Extract<Question, { kind: 'pulse' }>;

function round(offset: number | null = 0) {
	const said: Feedback[] = [];
	const measured: number[] = [];
	const bars: PlayedBar[] = [];
	const play = vi.fn(async ({ bpm, countIn }: { bpm: number; countIn: number }) => {
		const bar = { start: performance.now() + countIn * beatMs(bpm), stop: vi.fn() } as unknown as PlayedBar;
		bars.push(bar);
		return bar;
	});
	const state = { offset: offset ?? undefined };
	const tapping = new TapRound(
		{
			offset: () => state.offset,
			answered: () => said.length > 0,
			onanswer: (feedback) => said.push(feedback),
			oncalibrate: (value) => {
				measured.push(value);
				state.offset = value;
			}
		},
		play as unknown as ConstructorParameters<typeof TapRound>[1]
	);
	/** Taps at these times from the bar's first beat, `late` each, then runs the bar out. */
	const tapAt = (times: number[], late = 0) => {
		for (const time of times) tapping.clock.tap(bars.at(-1)!.start + time + late);
		vi.runAllTimers();
	};
	return { tapping, said, measured, bars, tapAt };
}

describe('a rhythm', () => {
	it('is right when each note is tapped, less the device’s delay', async () => {
		const { tapping, said, tapAt } = round(80);
		tapping.prepare(rhythm, undefined);
		expect(tapping.calibrating).toBe(false);
		await tapping.tapRhythm(rhythm);
		const beat = beatMs(tapping.bpm);
		tapAt([0, beat, 3 * beat], 80);
		expect(said).toMatchObject([{ correct: true }]);
		expect(tapping.marks).toEqual(['right', 'right', 'right']);
		expect(tapping.taps.map(Math.round)).toEqual([0, 4, 12]);
		expect(tapping.clock.phase).toBe('idle');
	});

	it('counts for half once it was played first (#371), until the next question', async () => {
		const { tapping, said, tapAt } = round();
		tapping.prepare(rhythm, undefined);
		await tapping.hear(rhythm);
		vi.runAllTimers();
		await tapping.tapRhythm(rhythm);
		const beat = beatMs(tapping.bpm);
		tapAt([0, beat, 3 * beat]);
		expect(said).toMatchObject([{ correct: true, heard: true }]);

		said.length = 0;
		tapping.clear();
		expect(tapping.marks).toEqual([]);
		await tapping.tapRhythm(rhythm);
		tapAt([0, beat, 3 * beat]);
		expect(said[0].heard).toBeUndefined();
	});

	it('is not judged when the round moves on during the count-in', async () => {
		const { tapping, said, bars } = round();
		tapping.prepare(rhythm, undefined);
		await tapping.tapRhythm(rhythm);
		tapping.clear();
		vi.runAllTimers();
		expect(bars[0].stop).toHaveBeenCalled();
		expect(said).toEqual([]);
	});
});

it('judges the pulse by the beats kept in silence', async () => {
	const { tapping, said, tapAt } = round();
	tapping.prepare(pulse, undefined);
	expect(tapping.bpm).toBe(90);
	await tapping.tapPulse(pulse);
	tapAt(Array.from({ length: 21 }, (_, i) => i * beatMs(90)));
	expect(said).toMatchObject([{ correct: true }]);
	expect(tapping.pulse?.deviations.every((deviation) => deviation !== null)).toBe(true);
});

describe('the device’s delay', () => {
	it('is measured first, and the rhythm keeps its tempo', async () => {
		const { tapping, measured, tapAt } = round(null);
		tapping.prepare(rhythm, undefined);
		expect(tapping.calibrating).toBe(true);
		const tempo = tapping.bpm;
		await tapping.calibrate();
		tapAt(Array.from({ length: CALIBRATION.beats }, (_, i) => i * beatMs(CALIBRATION.bpm)), 60);
		expect(measured).toHaveLength(1);
		expect(measured[0]).toBeCloseTo(60, 0);
		expect(tapping.calibrating).toBe(false);
		expect(tapping.bpm).toBe(tempo);
	});

	it('is asked for again when there were no taps to measure it by', async () => {
		const { tapping, measured, tapAt } = round();
		tapping.calibrating = true;
		await tapping.calibrate();
		tapAt([]);
		expect(measured).toEqual([]);
		expect(tapping.calibrationFailed).toBe(true);
		expect(tapping.calibrating).toBe(true);
	});
});
