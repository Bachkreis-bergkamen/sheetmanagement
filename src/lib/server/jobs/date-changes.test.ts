import { expect, it } from 'vitest';
import type { AccessList } from '#lib/access/access.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import type { Signup } from '#lib/signups/signups.ts';
import { memoryStore } from '../db/memory.ts';
import { dateChangeReminders } from './date-changes.ts';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const probe = (id: string, more: Partial<ShownEvent> = {}) =>
	({ id, type: 'probe', displayTitle: 'Probe', title: 'Probe', start: '2027-02-01T17:00:00Z', allDay: false, location: 'Aula', past: false, tentative: false, ...more }) as ShownEvent;
const said = (email: string, answer: Signup['answer']) => ({ email, answer }) as Signup;
const signups = new Map(['a', 'b'].map((id) => [id, [said('mia@x.org', 'yes'), said('ole@x.org', 'maybe'), said('ida@x.org', 'no'), said('weg@x.org', 'yes')]]));
const access = { members: ['mia@x.org', 'ole@x.org', 'ida@x.org', 'neu@x.org'].map((email) => ({ email })) } as unknown as AccessList;

async function run(...calendars: ShownEvent[][]) {
	const store = memoryStore();
	let sent: Awaited<ReturnType<typeof dateChangeReminders>> = [];
	for (const [i, events] of calendars.entries()) sent = await dateChangeReminders(store, events, signups, access, ({ start }) => start.slice(5, 16), NOW + i * 1800_000);
	return sent;
}

it('writes to those who said yes or maybe, with the old and the new', async () => {
	const later = [probe('a', { start: '2027-02-02T18:00:00Z' })];
	const sent = await run([probe('a')], later, later);
	expect(sent.map((one) => one.recipient)).toEqual(['mia@x.org', 'ole@x.org']);
	expect(sent[0]).toMatchObject({
		kind: 'date-change',
		notice: { title: 'Verschoben: Probe', body: 'Jetzt: 02-02T18:00 · Aula\nBisher: 02-01T17:00\nPasst es dir nicht mehr? Dann ändere deine Antwort.', url: '/kalender/a' },
		answers: { eventId: 'a' }
	});
});

it('says where it was when only the place is new', async () => {
	const church = [probe('a', { location: 'Kirche' })];
	expect((await run([probe('a')], church, church))[0].notice).toMatchObject({ title: 'Neuer Ort: Probe', body: expect.stringContaining('Jetzt: 02-01T17:00 · Kirche\nBisher: Aula\n') });
});

it('sends to the calendar, without answers, when the date is gone', async () => {
	const sent = await run([probe('a')], [], []);
	expect(sent[0]).toMatchObject({ notice: { title: 'Fällt aus: Probe', body: 'Der Termin findet nicht statt: 02-01T17:00 · Aula', url: '/kalender' } });
	expect(sent[0].answers).toBeUndefined();
});

it('asks for a new answer when the date was entered again', async () => {
	const again = [probe('neu', { start: '2027-02-03T17:00:00Z' })];
	expect((await run([probe('a')], again, again))[0]).toMatchObject({ notice: { url: '/kalender/neu', body: expect.stringContaining('noch einmal') }, answers: { eventId: 'neu' } });
});
