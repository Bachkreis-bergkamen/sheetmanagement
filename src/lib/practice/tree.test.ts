import { describe, expect, it } from 'vitest';
import { CYCLE_LEVELS, FULL_GROWN_AGE, levelStart, treeHours, treeStage, treeStartHours } from './tree.ts';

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
