import { describe, expect, it } from 'vitest';
import { isRecent, newestRecall } from './recall.ts';

describe('isRecent', () => {
	it.each([
		['2026-11-14', '2026-11-14', true], // the evening after the concert
		['2026-11-14', '2026-11-28', true],
		['2026-11-14', '2026-11-29', false],
		['2026-11-15', '2026-11-14', false],
		['2026-12-28', '2027-01-03', true]
	])('a concert on %s, looked at on %s: %s', (day, today, recent) => {
		expect(isRecent(day, today)).toBe(recent);
	});
});

describe('newestRecall', () => {
	const date = (album: string, day: string) => ({ album, title: album, day });

	it('asks about the latest of several dates', () => {
		expect(newestRecall([date('a', '2026-12-19'), date('c', '2026-12-20'), date('b', '2026-12-12')])?.album).toBe('c');
	});

	it('asks about nothing without a date', () => {
		expect(newestRecall([])).toBeUndefined();
	});
});
