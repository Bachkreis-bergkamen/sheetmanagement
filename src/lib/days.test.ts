import { expect, it } from 'vitest';
import { addDays, daysBefore } from './days.ts';

it.each([
	['2026-12-27', 5, '2027-01-01'],
	['2027-03-01', -1, '2027-02-28'],
	['2028-02-28', 1, '2028-02-29'],
	// Summer time begins and ends: still one day each.
	['2026-03-28', 2, '2026-03-30'],
	['2027-03-27', 1, '2027-03-28'],
	['2027-03-28', 1, '2027-03-29'],
	['2027-10-31', 1, '2027-11-01'],
	['2027-06-01', 0, '2027-06-01']
])('counts from %s by %i days to %s', (day, days, expected) => {
	expect(addDays(day, days)).toBe(expected);
	expect(daysBefore(day, -days)).toBe(expected);
});
