import { describe, expect, it } from 'vitest';
import { onThisDay } from './on-this-day.ts';

const on = (...days: string[]) => days.map((dateKey) => ({ id: dateKey, dateKey }));

describe('onThisDay', () => {
	it('finds the concert of the same day, with the years since', () => {
		expect(onThisDay(on('2005-12-24', '2006-12-24', '2006-12-23'), '2026-12-24')).toEqual({ concert: { id: '2006-12-24', dateKey: '2006-12-24' }, years: 20 });
	});

	it.each([
		['a quarter century before a decade', ['1996-12-24', '2001-12-24'], 25],
		['a decade before five years', ['2016-12-24', '2011-12-24'], 10],
		['five years before an odd number', ['1969-12-24', '2021-12-24'], 5],
		['the older of two equally round ones', ['2016-12-24', '1986-12-24'], 40]
	])('prefers %s', (_, days, years) => {
		expect(onThisDay(on(...days), '2026-12-24')?.years).toBe(years);
	});

	it('leaves out concerts known only by month or year, and today’s own', () => {
		expect(onThisDay(on('2006-12', '2006', '', '2026-12-24'), '2026-12-24')).toBeNull();
	});
});
