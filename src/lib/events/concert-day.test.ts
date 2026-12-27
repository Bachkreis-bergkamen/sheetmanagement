import { describe, expect, it } from 'vitest';
import { minuteOfDay, packingList, standing, stationsOf } from './concert-day.ts';

const ZONE = 'Europe/Berlin';
// 1 March, winter time: 18:00 in Bergkamen is 17:00 UTC.
const concert = { start: '2027-03-01T17:00:00Z', end: '2027-03-01T19:00:00Z', allDay: false };
const info = { arrive: '16:15', meet: 'Bühneneingang' };

describe('the stations of a concert day', () => {
	it('stand in the order of the day, whatever they come from', () => {
		const stations = stationsOf(
			concert,
			{
				info,
				rehearsals: [{ start: '2027-03-01T15:30:00Z', end: '2027-03-01T16:30:00Z', allDay: false, name: 'Anspielprobe', href: '/kalender/p' }],
				duties: [{ task: 'Aufbau', from: '15:00', to: '16:00', href: '/kalender/k/dienste' }, { task: 'Kuchen', href: '/kalender/k/dienste' }]
			},
			ZONE
		);
		expect(stations.map(({ kind, time }) => `${time} ${kind}`)).toEqual(['15:00 duty', '16:15 arrive', '16:30 rehearsal', '18:00 start', '20:00 end']);
	});

	it('are none for a concert without a time', () => {
		expect(stationsOf({ start: '2027-03-01', end: '2027-03-02', allDay: true }, {}, ZONE)).toEqual([]);
	});

	it('leave out an end after midnight', () => {
		expect(stationsOf({ ...concert, end: '2027-03-01T23:30:00Z' }, {}, ZONE).map(({ kind }) => kind)).toEqual(['start']);
	});
});

describe('where the day stands', () => {
	const stations = stationsOf(concert, { info }, ZONE);

	it.each([
		['in the morning', '08:15', { next: 0, left: 480, playing: false }],
		['on the minute one has to be there', '16:15', { next: 1, left: 105, playing: false }],
		['once it has begun', '18:00', { next: 2, left: 120, playing: true }],
		['when it is over', '20:00', { next: 3, left: 0, playing: false }]
	])('%s', (_, time, expected) => {
		expect(standing(stations, Number(time.slice(0, 2)) * 60 + Number(time.slice(3)))).toEqual(expected);
	});

	it('goes by the orchestra’s clock, also from abroad', () => {
		expect(minuteOfDay(new Date('2027-03-01T15:15:00Z'), ZONE)).toBe(16 * 60 + 15);
		expect(minuteOfDay(new Date('2027-02-28T23:05:00Z'), ZONE)).toBe(5);
	});
});

it('packs each thing on its own, and nothing twice', () => {
	expect(packingList({ bring: 'Notenständer, etwas zu trinken;\nBleistift, Notenständer' })).toEqual(['Notenständer', 'etwas zu trinken', 'Bleistift']);
	expect(packingList(undefined)).toEqual([]);
});
