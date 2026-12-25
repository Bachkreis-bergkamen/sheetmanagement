import { expect, it } from 'vitest';
import { GREETING_MAX, greetingText, resultsOf, resultsOut, votingFor, votingOpen, wallClock } from './favourites.ts';

const BERLIN = 'Europe/Berlin';
const event = { start: '2027-02-28T17:00:00+01:00', allDay: false };

it('reads the orchestra’s clock whatever the offset', () => {
	expect(wallClock('2027-02-28T17:00:00+01:00', BERLIN)).toBe('2027-02-28T17:00');
	expect(wallClock('2027-06-01T15:30:00Z', BERLIN)).toBe('2027-06-01T17:30');
	expect(wallClock('2027-06-01T17:30:00', BERLIN)).toBe('2027-06-01T17:30');
	expect(wallClock(new Date('2027-02-28T23:30:00Z'), BERLIN)).toBe('2027-03-01T00:30');
});

it('asks from the start until the end of the next day', () => {
	const voting = votingFor(event, ['Egmont', 'Bolero'], BERLIN)!;
	expect(voting).toEqual({ from: '2027-02-28T17:00', until: '2027-03-01' });
	expect(['2027-02-28T16:59', '2027-02-28T17:00', '2027-03-01T23:59', '2027-03-02T00:00'].map((now) => votingOpen(voting, now))).toEqual([false, true, true, false]);
	expect(resultsOut(voting, '2027-02-28T23:59')).toBe(false);
	expect(resultsOut(voting, '2027-03-01T00:00')).toBe(true);
});

it('doesn’t ask without a time or a choice', () => {
	expect(votingFor(undefined, ['A', 'B'], BERLIN)).toBeNull();
	expect(votingFor({ ...event, allDay: true }, ['A', 'B'], BERLIN)).toBeNull();
	expect(votingFor(event, ['Zugabe', 'Zugabe'], BERLIN)).toBeNull();
});

it('puts the favourite first and leaves out pieces no longer played', () => {
	expect(resultsOf(['A', 'B', 'C', 'A'], new Map([['B', 4], ['C', 1], ['Weg', 9]]))).toEqual([
		{ title: 'B', votes: 4, percent: 100 },
		{ title: 'C', votes: 1, percent: 25 },
		{ title: 'A', votes: 0, percent: 0 }
	]);
});

it('takes a greeting within its length, or none', () => {
	expect(greetingText('  Danke!\r\nSchön war’s. ')).toBe('Danke!\nSchön war’s.');
	expect(greetingText('  ')).toBeNull();
	expect(greetingText(7)).toBeNull();
	expect(greetingText('x'.repeat(GREETING_MAX + 1))).toBe('long');
});
