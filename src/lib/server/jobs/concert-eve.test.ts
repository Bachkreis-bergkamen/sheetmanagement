import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessList } from '#lib/access/access.ts';
import type { DateInfo } from '#lib/events/date-info.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import type { Signup } from '#lib/signups/signups.ts';

const infos = new Map<string, DateInfo>();
vi.mock('../date-info.ts', () => ({ allDateInfo: async () => infos }));
const { concertEveReminders, eveBody } = await import('./concert-eve.ts');

const concert = (more: Partial<ShownEvent> = {}) =>
	({ id: 'k1', type: 'konzert', displayTitle: 'Frühjahrskonzert', location: 'Aula', past: false, tentative: false, daysUntil: 1, ...more }) as unknown as ShownEvent;
const said = (email: string, answer: Signup['answer']) => ({ email, answer }) as Signup;
const signups = new Map([['k1', [said('mia@example.org', 'yes'), said('ole@example.org', 'maybe'), said('ida@example.org', 'no'), said('weg@example.org', 'yes')]]]);
const access = { members: [{ email: 'mia@example.org' }, { email: 'ole@example.org' }, { email: 'ida@example.org' }] } as unknown as AccessList;
const when = () => 'Montag, 1. März, 17:00';
// 28 February 2027 in Berlin.
const AFTERNOON = Date.parse('2027-02-28T15:30:00+01:00');
const MORNING = Date.parse('2027-02-28T10:00:00+01:00');

const run = (events: ShownEvent[], now = AFTERNOON) => concertEveReminders(events, signups, access, when, now);

beforeEach(() => infos.clear());

describe('the afternoon before a concert (#578)', () => {
	it('writes to members who said yes, and only them', async () => {
		infos.set('k1', { arrive: '16:15', meet: 'Bühneneingang', wear: 'Ganz in Schwarz' });
		const sent = await run([concert()]);
		expect(sent.map((one) => [one.kind, one.subject, one.recipient])).toEqual([['concert-eve', 'k1', 'mia@example.org']]);
		expect(sent[0]?.notice).toMatchObject({
			title: 'Morgen: Frühjahrskonzert',
			body: 'Da sein: bis 16:15 Uhr · Bühneneingang\nMontag, 1. März, 17:00 · Aula\nKleidung: Ganz in Schwarz',
			url: '/kalender/k1'
		});
	});

	it('waits for the afternoon', async () => {
		expect(await run([concert()], MORNING)).toEqual([]);
	});

	it('leaves out rehearsals, unconfirmed dates and other days', async () => {
		expect(await run([concert({ type: 'probe' }), concert({ tentative: true }), concert({ daysUntil: 0 }), concert({ daysUntil: 2 })])).toEqual([]);
	});

	it('still has start and place without "Gut zu wissen", and keeps a long note short', () => {
		expect(eveBody(when(), 'Aula', undefined)).toBe('Montag, 1. März, 17:00 · Aula');
		expect(eveBody(when(), undefined, { note: 'x'.repeat(1000) }).length).toBeLessThan(400);
	});
});
