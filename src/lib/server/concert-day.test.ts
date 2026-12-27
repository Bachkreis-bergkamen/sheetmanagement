import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShownEvent } from '#lib/events/schedule.ts';

/** The start page on a concert's day: who sees it, and what is on it. */

const duties = vi.fn(async (_email: string) => [
	{ slot: { eventId: 'konzert', task: 'Aufbau', from: '15:00', to: '16:00' } },
	{ slot: { eventId: 'anderes', task: 'Kasse', from: '17:00' } }
]);
vi.mock('./duties.ts', () => ({ myDuties: duties }));
const { concertDay } = await import('./concert-day.ts');

const event = (id: string, type: string, start: string, end: string, more = {}) => ({ id, type, start, end, allDay: false, daysUntil: 0, displayTitle: id, location: 'Stadthalle, Bergkamen', ...more }) as ShownEvent;
const concert = event('konzert', 'konzert', '2027-03-01T17:00:00Z', '2027-03-01T19:00:00Z');
const rehearsal = event('Anspielprobe', 'probe', '2027-03-01T15:30:00Z', '2027-03-01T16:30:00Z');
const nextWeek = event('Probe', 'probe', '2027-03-08T15:30:00Z', '2027-03-08T16:30:00Z');
const asked = { mine: true, answer: 'yes' as const, info: { arrive: '16:15', bring: 'Wasser' }, seen: [rehearsal, concert, nextWeek], email: 'Mia@x.org', now: new Date('2027-03-01T09:00:00Z') };

beforeEach(() => duties.mockClear());

describe('concertDay', () => {
	it('holds the day’s own rehearsal and the member’s own jobs for this concert', async () => {
		const day = await concertDay(concert, asked);
		expect(day?.stations.map(({ time, kind, name }) => [time, name ?? kind])).toEqual([['15:00', 'Aufbau'], ['16:15', 'arrive'], ['16:30', 'Anspielprobe'], ['18:00', 'start'], ['20:00', 'end']]);
		expect(day).toMatchObject({ minute: 600, pack: ['Wasser'] });
		expect(day?.mapUrl).toContain('Stadthalle%2C%20Bergkamen');
		expect(duties).toHaveBeenCalledWith('mia@x.org');
	});

	it('is there for someone who hasn’t answered yet', async () => {
		expect(await concertDay(concert, { ...asked, answer: undefined })).not.toBeNull();
	});

	it.each([
		['another day', { ...concert, daysUntil: 1 }, asked],
		['another orchestra’s concert', concert, { ...asked, mine: false }],
		['someone who can’t come', concert, { ...asked, answer: 'no' as const }],
		['a concert without a time', { ...concert, allDay: true }, asked]
	])('is not there on %s, and reads nothing', async (_, date, options) => {
		expect(await concertDay(date, options)).toBeNull();
		expect(duties).not.toHaveBeenCalled();
	});
});
