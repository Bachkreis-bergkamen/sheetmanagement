import { describe, expect, it } from 'vitest';
import {
	addDays,
	beatSeconds,
	CYCLE_LEVELS,
	FULL_GROWN_AGE,
	GRACE_MINUTES,
	IDLE_MINUTES,
	levelStart,
	MAX_BEAT_SECONDS,
	PracticeClock,
	practiceMonth,
	practiceWeek,
	SESSION_HOURS,
	treeHours,
	treeStage,
	treeStartHours,
	weekStart
} from './practice.ts';

const h = (hours: number) => hours * 3600;

describe('treeStage', () => {
	it('lets the first tree take 50 h, each later one a little more, slowly and then more steeply, at most 100 h', () => {
		expect([0, 1, 2, 3, 4, 5, 6, 20].map(treeHours)).toEqual([50, 52.5, 60, 72.5, 90, 100, 100, 100]);
		expect([0, 1, 2, 3].map(treeStartHours)).toEqual([0, 50, 102.5, 162.5]);
		expect(treeStage(h(49.9))).toMatchObject({ grove: 0, species: 'apple' });
		expect(treeStage(h(50))).toMatchObject({ kind: 'seed', step: 0, level: CYCLE_LEVELS, grove: 1, species: 'cherry', from: h(50), next: h(52.1) });
		expect(treeStage(h(102.5))).toMatchObject({ kind: 'seed', grove: 2, species: 'pear' });
		expect(treeStage(h(treeStartHours(6)))).toMatchObject({ kind: 'seed', grove: 6, species: 'apple' });
		expect(treeStage(h(treeStartHours(6) + 100))).toMatchObject({ kind: 'seed', grove: 7 });
	});

	it('has three steps for the seed, the seedling and the small tree', () => {
		expect(treeStage(0)).toMatchObject({ kind: 'seed', step: 0, level: 0, from: 0, next: h(2), progress: 0 });
		expect(treeStage(h(2))).toMatchObject({ kind: 'seed', step: 1, level: 1, next: h(4) });
		expect(treeStage(h(6))).toMatchObject({ kind: 'seedling', step: 0, from: h(6) });
		expect(treeStage(h(13.5))).toMatchObject({ kind: 'sapling', step: 0, age: 0 });
		expect(treeStage(h(19))).toMatchObject({ kind: 'sapling', step: 2, level: 8, next: h(22) });
		expect(treeStage(h(22))).toMatchObject({ kind: 'tree', level: 9, step: 0, age: 1, crown: 'leaves' });
	});

	it('keeps the fruit tree busy with milestones: buds, a first blossom, full bloom, first fruit, ripe fruit', () => {
		const crowns = [22, 25, 28, 31, 34, 37, 40, 43, 46, 48].map((hours) => treeStage(h(hours)).crown);
		expect(crowns).toEqual(['leaves', 'leaves', 'buds', 'blossom', 'blossoms', 'bloom', 'fruitlet', 'fruit', 'ripe', 'ripe']);
		expect(treeStage(h(47.9))).toMatchObject({ complete: false });
		expect(treeStage(h(48))).toMatchObject({ kind: 'tree', age: FULL_GROWN_AGE, complete: true, grove: 0, next: h(50) });
	});

	it('never goes back as the time grows, with at most 3 h per stage on the first tree', () => {
		let last = -1;
		for (let minutes = 0; minutes < 2000 * 60; minutes += 7) {
			const stage = treeStage(minutes * 60);
			expect(stage.level).toBeGreaterThanOrEqual(last);
			expect(stage.from).toBeLessThanOrEqual(minutes * 60);
			expect(stage.next).toBeGreaterThan(minutes * 60);
			last = stage.level;
		}
		for (let level = 0; level < CYCLE_LEVELS; level++) expect(levelStart(level + 1) - levelStart(level)).toBeLessThanOrEqual(h(3));
	});

	it('finds the grove at once however long the member has practised, and takes odd totals as none', () => {
		expect([5, 6, 7, 1000].map(treeStartHours)).toEqual([325, 425, 525, 99_825]);
		expect(treeStage(h(424.9))).toMatchObject({ grove: 5 });
		expect(treeStage(h(425))).toMatchObject({ grove: 6, kind: 'seed', from: h(425) });
		expect(treeStage(h(99_825))).toMatchObject({ grove: 1000, kind: 'seed', from: h(99_825), next: h(99_829) });
		expect(treeStage(h(99_824.9))).toMatchObject({ grove: 999, complete: true });
		expect(treeStage(Infinity)).toMatchObject({ grove: 0, level: 0 });
		expect(treeStage(Number.NaN)).toMatchObject({ grove: 0, level: 0 });
	});

	it('shows the way to the next stage', () => {
		expect(treeStage(h(1)).progress).toBeCloseTo(0.5);
		expect(treeStage(h(23.5)).progress).toBeCloseTo(0.5);
		expect(treeStage(-5)).toMatchObject({ kind: 'seed', progress: 0 });
	});
});

describe('days and periods', () => {
	it('counts weeks from Monday, also across months and years', () => {
		expect(weekStart('2026-10-24')).toBe('2026-10-19'); // a Saturday
		expect(weekStart('2026-10-19')).toBe('2026-10-19');
		expect(weekStart('2026-10-25')).toBe('2026-10-19'); // Sunday ends the week
		expect(weekStart('2027-01-01')).toBe('2026-12-28');
		expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // over the change to summer time
	});

	const days = [
		{ day: '2026-10-18', seconds: 600 },
		{ day: '2026-10-19', seconds: 1800 },
		{ day: '2026-10-21', seconds: 3600 },
		{ day: '2026-10-24', seconds: 900 },
		{ day: '2026-09-30', seconds: 1200 }
	];

	it('sums a week, Monday to Sunday, with empty days as 0', () => {
		const week = practiceWeek(days, '2026-10-24');
		expect(week.start).toBe('2026-10-19');
		expect(week.days.map((day) => day.seconds)).toEqual([1800, 0, 3600, 0, 0, 900, 0]);
		expect(week.total).toBe(6300);
		const before = practiceWeek(days, '2026-10-24', -1);
		expect(before.start).toBe('2026-10-12');
		expect(before.total).toBe(600);
	});

	it('sums a month, every day of it', () => {
		const october = practiceMonth(days, '2026-10-24');
		expect(october.start).toBe('2026-10-01');
		expect(october.days).toHaveLength(31);
		expect(october.total).toBe(600 + 1800 + 3600 + 900);
		const september = practiceMonth(days, '2026-10-24', -1);
		expect(september.days).toHaveLength(30);
		expect(september.total).toBe(1200);
		expect(practiceMonth([], '2028-02-10').days).toHaveLength(29);
		expect(practiceMonth([], '2026-01-31', -1).start).toBe('2025-12-01');
	});
});

describe('beatSeconds', () => {
	it('takes whole seconds up to the most one report may add', () => {
		expect(beatSeconds(30)).toBe(30);
		expect(beatSeconds(29.6)).toBe(30);
		expect(beatSeconds(10_000)).toBe(MAX_BEAT_SECONDS);
		expect(beatSeconds(-5)).toBe(0);
		expect(beatSeconds('30')).toBe(0);
		expect(beatSeconds(Number.NaN)).toBe(0);
	});
});

describe('PracticeClock', () => {
	const run = (clock: PracticeClock, from: number, seconds: number, visible = true) => {
		for (let at = from + 5000; at <= from + seconds * 1000; at += 5000) clock.tick(at, visible);
		return from + seconds * 1000;
	};

	it('counts while visible and in use', () => {
		const clock = new PracticeClock(0);
		let now = run(clock, 0, 60);
		expect(clock.take()).toBe(60);
		now = run(clock, now, 60, false);
		expect(clock.take()).toBe(0);
		clock.activity(now);
		run(clock, now, 30);
		expect(clock.take()).toBe(30);
	});

	it('pauses after a while without a touch', () => {
		const clock = new PracticeClock(0);
		const now = run(clock, 0, IDLE_MINUTES * 60 + 300);
		expect(clock.idle(now)).toBe(true);
		expect(clock.inGrace(now)).toBe(true);
		// The tick that finds it idle adds nothing yet.
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000 - 5000);
	});

	it('counts the pause after all when the member touches it within the grace (#304)', () => {
		const clock = new PracticeClock(0);
		let now = run(clock, 0, IDLE_MINUTES * 60 + 300);
		clock.activity(now);
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000 + 300_000);
		now = run(clock, now, 10);
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000 + 310_000);
	});

	it('drops the pause once the grace is over, and counts again from the next touch', () => {
		const clock = new PracticeClock(0);
		let now = run(clock, 0, (IDLE_MINUTES + GRACE_MINUTES) * 60 + 60);
		expect(clock.inGrace(now)).toBe(false);
		clock.activity(now);
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000 - 5000);
		now = run(clock, now, 10);
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000 + 5000);
	});

	it('does not count a hidden pause', () => {
		const clock = new PracticeClock(0);
		let now = run(clock, 0, IDLE_MINUTES * 60);
		now = run(clock, now, 300, false);
		clock.activity(now);
		// Only the visible time up to the pause; the five minutes with the screen off add nothing.
		expect(clock.counted).toBe(IDLE_MINUTES * 60_000);
	});

	it('adds nothing for a long gap between ticks (the device slept)', () => {
		const clock = new PracticeClock(0);
		clock.tick(10 * 60_000, true);
		expect(clock.counted).toBe(0);
	});

	it('counts one opening for at most the session cap', () => {
		const clock = new PracticeClock(0);
		let now = 0;
		for (let minute = 0; minute < SESSION_HOURS * 60 + 30; minute++) {
			now = run(clock, now, 60);
			clock.activity(now);
		}
		expect(clock.full()).toBe(true);
		expect(clock.counted).toBe(SESSION_HOURS * 3600_000);
	});

	it('hands out at most one report’s worth at a time and keeps the rest', () => {
		const clock = new PracticeClock(0);
		run(clock, 0, 90);
		expect(clock.take()).toBe(MAX_BEAT_SECONDS);
		expect(clock.take()).toBe(30);
		expect(clock.take()).toBe(0);
	});
});
