import { describe, expect, it } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { changeSubject, compareDates, type KnownDates } from './date-changes.ts';

const HOUR = 3600_000;
const T0 = Date.parse('2027-01-10T10:00:00Z');
const event = (id: string, more: Partial<ShownEvent> = {}) => {
	const title = more.displayTitle ?? `Probe ${id}`;
	return { id, type: 'probe', displayTitle: title, title, start: '2027-02-01T17:00:00Z', allDay: false, location: 'Aula, Musterstraße 1', past: false, tentative: false, ...more } as ShownEvent;
};
const others = [event('x', { start: '2027-03-01T17:00:00Z' }), event('y', { start: '2027-03-08T17:00:00Z' })];

/** Runs half an hour apart, each with the calendar as it is then. */
function runs(...calendars: ShownEvent[][]): KnownDates {
	let known: KnownDates | null = null;
	calendars.forEach((events, i) => (known = compareDates(known, events, T0 + (i * HOUR) / 2)));
	return known!;
}
const kinds = (known: KnownDates) => known.changes.map((change) => [change.eventId, change.kind]);

describe('dates that change (#594)', () => {
	it('says nothing on the first run or when nothing changed', () => {
		expect(kinds(runs([event('a')]))).toEqual([]);
		expect(kinds(runs([event('a')], [event('a')], [event('a')]))).toEqual([]);
	});

	it('tells of a new start once it has stayed the same for a run', () => {
		const later = event('a', { start: '2027-02-01T18:00:00Z' });
		expect(kinds(runs([event('a')], [later]))).toEqual([]);
		const known = runs([event('a')], [later], [later]);
		expect(kinds(known)).toEqual([['a', 'moved']]);
		expect(known.changes[0]).toMatchObject({ from: { start: '2027-02-01T17:00:00Z' }, to: { start: '2027-02-01T18:00:00Z' } });
		// Noticed once, also on the runs after.
		expect(kinds(runs([event('a')], [later], [later], [later], [later]))).toHaveLength(1);
	});

	it('says nothing about a slip put right, and only the last of two corrections', () => {
		const wrong = event('a', { start: '2027-02-10T17:00:00Z' });
		const right = event('a', { start: '2027-02-02T17:00:00Z' });
		expect(kinds(runs([event('a')], [wrong], [event('a')], [event('a')]))).toEqual([]);
		expect(runs([event('a')], [wrong], [right], [right]).changes.map((change) => change.to?.start)).toEqual([right.start]);
	});

	it('tells of a new place, but not of a more exact address or a first one', () => {
		const at = (location?: string) => [event('a', { location })];
		expect(kinds(runs(at('Aula, Musterstraße 1'), at('Kirche'), at('Kirche')))).toEqual([['a', 'place']]);
		expect(kinds(runs(at('Aula'), at('aula, Musterstraße 1, 59192 Bergkamen'), at('aula, Musterstraße 1, 59192 Bergkamen')))).toEqual([]);
		expect(kinds(runs(at(undefined), at('Kirche'), at('Kirche')))).toEqual([]);
		expect(kinds(runs(at('Kirche'), at(undefined), at(undefined)))).toEqual([]);
	});

	it('does not take a time filled in for the day as a move', () => {
		const day = event('a', { start: '2027-02-01', allDay: true });
		expect(kinds(runs([day], [event('a')], [event('a')]))).toEqual([]);
		const next = event('a', { start: '2027-02-03T17:00:00Z' });
		expect(kinds(runs([day], [next], [next]))).toEqual([['a', 'moved']]);
	});

	it('waits with an unconfirmed date until it is confirmed', () => {
		const maybe = event('a', { start: '2027-02-05T17:00:00Z', tentative: true });
		const sure = event('a', { start: '2027-02-05T17:00:00Z' });
		expect(kinds(runs([event('a')], [maybe], [maybe], [maybe]))).toEqual([]);
		expect(kinds(runs([event('a')], [maybe], [sure], [sure]))).toEqual([['a', 'moved']]);
	});

	it('tells of a date that is gone, or called off in its title, once', () => {
		expect(kinds(runs([event('a'), ...others], others))).toEqual([]);
		expect(kinds(runs([event('a'), ...others], others, others, others))).toEqual([['a', 'off']]);
		const off = event('a', { displayTitle: 'Probe a fällt aus' });
		expect(kinds(runs([event('a'), ...others], [off, ...others], [off, ...others], others, others))).toEqual([['a', 'off']]);
	});

	it('says nothing when a date was only missing for one run', () => {
		expect(kinds(runs([event('a'), ...others], others, [event('a'), ...others], others))).toEqual([]);
	});

	it('takes several dates gone at once for trouble with the calendar', () => {
		const all = ['a', 'b', 'c', 'd'].map((id) => event(id));
		expect(kinds(runs(all, [], []))).toEqual([]);
		expect(kinds(runs(all, [], [], all, all))).toEqual([]);
	});

	it('knows a date entered again: moved when it differs, nothing when it is the same', () => {
		const same = event('neu', { displayTitle: 'Probe a' });
		const other = event('neu', { displayTitle: 'Probe a', start: '2027-02-03T17:00:00Z' });
		expect(kinds(runs([event('a')], [same], [same]))).toEqual([]);
		const known = runs([event('a')], [other], [other]);
		expect(known.changes).toMatchObject([{ kind: 'moved', eventId: 'a', nowId: 'neu', to: { start: other.start } }]);
		// Next week's rehearsal was there all along: it doesn't stand in for this one.
		const weekly = event('b', { displayTitle: 'Probe a', start: '2027-02-08T17:00:00Z' });
		expect(kinds(runs([event('a'), weekly], [weekly], [weekly]))).toEqual([['a', 'off']]);
	});

	it('forgets dates that are over, and starts afresh after a long break', () => {
		const soon = event('a', { start: '2027-01-10T10:10:00Z' });
		expect(kinds(runs([soon], [], []))).toEqual([]);
		const known = compareDates(compareDates(null, [event('a')], T0), [event('a', { start: '2027-02-02T17:00:00Z' })], T0 + 72 * HOUR);
		expect(known.dates.a.maybe).toBeUndefined();
		expect(known.changes).toEqual([]);
	});

	it('keeps a change for a day, and a second move counts as another one', () => {
		const later = event('a', { start: '2027-02-01T18:00:00Z' });
		const known = runs([event('a')], [later], [later]);
		expect(compareDates(known, [later], T0 + 20 * HOUR).changes).toHaveLength(1);
		expect(compareDates(known, [later], T0 + 26 * HOUR).changes).toHaveLength(0);
		const again = event('a', { start: '2027-02-02T18:00:00Z' });
		const second = runs([event('a')], [later], [later], [again], [again]);
		expect(second.changes).toHaveLength(1);
		expect(changeSubject(second.changes[0])).not.toBe(changeSubject(known.changes[0]));
	});
});
