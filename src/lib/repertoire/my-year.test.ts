import { describe, expect, it } from 'vitest';
import type { ChronicleConcert } from './chronicle.ts';
import { lookBackYear, myYear, pickYear, wasThere, yearsOf } from './my-year.ts';

const piece = (title: string, composer?: string) => ({ title, pieceId: title, composer });
const concert = (id: string, dateKey: string, program: ChronicleConcert['program']): ChronicleConcert => ({ id, title: id, dateKey, program });

const egmont = piece('Egmont', 'Beethoven');
const fifth = piece('Fünfte', 'Beethoven');
const morning = piece('Morgenstimmung', 'Grieg');
const old = concert('Alt', '2019-05-01', [egmont]);
const spring = concert('Frühling', '2026-03-14', [egmont, morning]);
const autumn = concert('Herbst', '2026-11-07', [fifth, morning]);
const last = concert('Vorjahr', '2025-11-07', [morning]);
const source = {
	played: [autumn, spring, last],
	all: [old, last, spring, autumn],
	rehearsals: ['2026-11-01', '2026-11-04', '2025-10-01'],
	practice: [
		{ day: '2026-10-01', seconds: 600 },
		{ day: '2026-11-02', seconds: 900 },
		{ day: '2026-11-03', seconds: 0 },
		{ day: '2025-01-02', seconds: 60 }
	]
};

describe('a member’s year', () => {
	it('adds up the concerts, pieces, rehearsals and practice of that year only', () => {
		const year = myYear(2026, source);
		expect(year.concerts.map(({ concert }) => concert.id)).toEqual(['Frühling', 'Herbst']);
		expect(year.pieces).toBe(3);
		expect(year.rehearsals).toBe(2);
		expect(year.practice).toEqual({ seconds: 1500, days: 2, bestMonth: 10 });
		expect(year.months[2]).toEqual({ concerts: 1, rehearsals: 0 });
		expect(year.months[10]).toEqual({ concerts: 1, rehearsals: 2 });
	});

	it('calls a piece new only if the orchestra had never played it, also without this member', () => {
		const year = myYear(2026, source);
		expect(year.debuts).toEqual([fifth]);
		expect(year.concerts.map(({ debuts }) => debuts)).toEqual([[], [0]]);
	});

	it('names a composer only when one leads', () => {
		expect(myYear(2026, source).topComposer).toEqual({ name: 'Beethoven', pieces: 2 });
		expect(myYear(2025, source).topComposer).toBeUndefined();
		const tied = [concert('Beide', '2026-01-01', [egmont, fifth, morning, piece('Peer Gynt', 'Grieg')])];
		expect(myYear(2026, { ...source, played: tied }).topComposer).toBeUndefined();
	});

	it('counts a concert known only by its year, but in no month', () => {
		const year = myYear(2026, { ...source, played: [concert('Irgendwann', '2026', [egmont])], rehearsals: [] });
		expect(year.concerts).toHaveLength(1);
		expect(year.months.every((month) => month.concerts === 0)).toBe(true);
	});

	it('has no practice time without any', () => {
		expect(myYear(2026, { ...source, practice: [] }).practice).toBeUndefined();
	});
});

describe('who was there', () => {
	it('goes by the list where one was taken, else by the answer', () => {
		expect(wasThere({ present: true }, true, false)).toBe(true);
		expect(wasThere({ present: false }, true, true)).toBe(false);
		expect(wasThere(undefined, true, true)).toBe(false);
		expect(wasThere(undefined, false, true)).toBe(true);
		expect(wasThere(undefined, false, false)).toBe(false);
	});
});

describe('which year', () => {
	it('lists the years with anything in them, newest first', () => {
		expect(yearsOf(source)).toEqual([2026, 2025]);
		expect(yearsOf({ played: [concert('?', '', [])], rehearsals: [], practice: [{ day: '2026-01-01', seconds: 0 }] })).toEqual([]);
	});

	it('is pointed to from mid-December to the end of January', () => {
		expect(lookBackYear('2026-12-14')).toBeNull();
		expect(lookBackYear('2026-12-15')).toBe(2026);
		expect(lookBackYear('2027-01-31')).toBe(2026);
		expect(lookBackYear('2027-02-01')).toBeNull();
	});

	it('shows the one asked for, else the one that just ended, else the newest', () => {
		expect(pickYear([2026, 2025], '2025', '2026-12-24')).toBe(2025);
		expect(pickYear([2027, 2026], null, '2027-01-10')).toBe(2026);
		expect(pickYear([2027, 2026], '1900', '2027-03-10')).toBe(2027);
		expect(pickYear([2025], null, '2027-03-10')).toBe(2025);
		expect(pickYear([], null, '2027-03-10')).toBeUndefined();
	});
});
