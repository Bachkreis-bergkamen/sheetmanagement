import { describe, expect, it } from 'vitest';
import { forestView, goalHours, MAX_SHOWN, runUpStart, stageOf, type Planted } from './forest.ts';

const tree = (email: string, hours: number, since = 0): Planted => ({ email, total: hours * 3600, since: since * 3600 });

describe('runUpStart', () => {
	it('begins twelve weeks before the concert', () => {
		expect(runUpStart('2027-03-01', undefined, '2026-12-25')).toBe('2026-12-07');
	});
	it('begins after the concert before, when that was later', () => {
		expect(runUpStart('2027-03-01', '2026-12-13', '2026-12-25')).toBe('2026-12-14');
	});
	it('has not begun yet', () => {
		expect(runUpStart('2027-06-01', undefined, '2026-12-25')).toBeNull();
	});
});

it('asks one hour a week of every tree, and never nothing', () => {
	expect(goalHours(10, '2026-12-07', '2027-03-01')).toBe(120);
	expect(goalHours(4, '2027-02-28', '2027-03-01')).toBe(4);
});

describe('forestView', () => {
	const runUp = { start: '2026-12-07', day: '2027-03-01' };

	it('shows nothing with fewer than three trees', () => {
		expect(forestView([tree('a@x.org', 5), tree('b@x.org', 9)], 'a@x.org', runUp)).toBeNull();
	});

	it('gives levels and the shared hours, never who or how long', () => {
		const view = forestView([tree('a@x.org', 5, 1.5), tree('b@x.org', 40, 2), tree('c@x.org', 0)], 'a@x.org', runUp)!;
		expect(view.goal).toEqual({ hours: 36, done: 3 });
		expect(view.trees.filter((each) => each.mine)).toHaveLength(1);
		expect(JSON.stringify(view)).not.toContain('x.org');
		expect(Object.keys(view.trees[0]).sort()).toEqual(['level', 'mine']);
	});

	it('stands in the same order whoever joined first', () => {
		const planted = [tree('a@x.org', 5), tree('b@x.org', 40), tree('c@x.org', 0)];
		expect(forestView([...planted].reverse(), 'z', null)).toEqual(forestView(planted, 'z', null));
	});

	it('always draws the member’s own tree and counts the rest', () => {
		const many = Array.from({ length: MAX_SHOWN + 5 }, (_, i) => tree(`m${i}@x.org`, i));
		for (const { email } of many) {
			const view = forestView(many, email, null)!;
			expect(view.trees).toHaveLength(MAX_SHOWN);
			expect(view.trees.some((each) => each.mine)).toBe(true);
			expect(view.more).toBe(5);
		}
	});
});

it('draws a level as it begins', () => {
	expect(stageOf(12)).toMatchObject({ level: 12, progress: 0 });
});
