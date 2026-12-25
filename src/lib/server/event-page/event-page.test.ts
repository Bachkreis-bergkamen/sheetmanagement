import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import { ALL_ON } from '#lib/features.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import type { Library } from '#lib/server/library.ts';

/** A date's page (/kalender/[id], #483): who sees what of sign-ups, attendance and notes, and what its forms save. */

const sheet = fakeSheet();
const features = { ...ALL_ON };
const today = '2026-12-20';
const byId = new Map<string, ShownEvent>();
const calendar = { change: vi.fn(), orchestras: vi.fn(), write: true };
const data = { signups: null as unknown, access: null as unknown, attendance: null as unknown, notes: new Map<string, unknown>() };

vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/env.ts', () => ({ features: () => features, isOn: (feature: keyof typeof features) => features[feature], appEnv: () => ({}), isDemo: () => false }));
vi.mock('#lib/server/members.ts', () => ({ today: () => today }));
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => ({ schedule: { ok: true, byId, events: [...byId.values()] } }) }));
vi.mock('#lib/server/services.ts', () => ({ calendarWriteEnabled: () => calendar.write }));
vi.mock('#lib/server/schedule.ts', () => ({
	calendarRange: () => ({ from: new Date('2023-12-20'), to: new Date('2028-06-20') }),
	changeCalendarEvent: (...args: unknown[]) => calendar.change(...args),
	setEventOrchestras: (...args: unknown[]) => calendar.orchestras(...args)
}));
vi.mock('#lib/server/auth/index.ts', async () => {
	const { error } = await import('@sveltejs/kit');
	return { requireRight: (locals: App.Locals, right: Right) => void (locals.access.rights.has(right) || error(403, 'no right')) };
});
vi.mock('#lib/server/feedback.ts', () => ({
	feedbackUser: (locals: App.Locals) => (locals.access.member ? locals.access.user : null),
	formText: (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max)
}));
const saveSignup = vi.fn();
const withdrawSignup = vi.fn();
vi.mock('#lib/server/signups.ts', () => ({ saveSignup: (...args: unknown[]) => saveSignup(...args), withdrawSignup: (...args: unknown[]) => withdrawSignup(...args) }));
vi.mock('#lib/server/repertoire.ts', () => ({
	getSignups: async () => data.signups,
	getAccessList: async () => data.access,
	getAttendance: async () => data.attendance,
	getRehearsalNotes: async () => ({ byEvent: data.notes })
}));

const { eventAttendance } = await import('./attendance.ts');
const { dateForm, orchestraChoice, saveDate, saveOrchestras } = await import('./dates.ts');
const { eventRehearsalNote, saveRehearsalNote } = await import('./rehearsal-note.ts');
const { answerEvent, eventSignups, withdrawAnswer } = await import('./signups.ts');

const MIA = { email: 'mia@example.org', name: 'Mia Beispiel' };
const signedIn = (rights: Right[] = [], scopes?: Map<Right, string[]>) =>
	({ auth: 'on', access: { user: MIA, member: true, rights: new Set<Right>(['ansehen', ...rights]), scopes } }) as unknown as App.Locals;
const stranger = { auth: 'on', access: { user: null, member: false, rights: new Set() } } as unknown as App.Locals;
const post = (fields: Parameters<typeof formData>[0]) => new Request('http://app/', { method: 'POST', body: formData(fields) });

function event(id: string, type: ShownEvent['type'], daysUntil: number, more: Partial<ShownEvent> = {}): ShownEvent {
	const shown = {
		id,
		type,
		title: id,
		displayTitle: id,
		tentative: false,
		start: '2026-12-22T18:00:00+01:00',
		end: '2026-12-22T20:00:00+01:00',
		allDay: false,
		rehearsalIds: [],
		daysUntil,
		past: daysUntil < 0,
		date: { long: `Tag ${daysUntil}` },
		...more
	} as unknown as ShownEvent;
	byId.set(id, shown);
	return shown;
}

const member = (email: string, name: string, instrument: string) => ({ email, name, instrument, groups: [], orchestras: [], status: 'aktiv' });

beforeEach(() => {
	byId.clear();
	Object.assign(features, ALL_ON);
	Object.assign(data, { signups: null, access: null, attendance: null, notes: new Map() });
	for (const key of Object.keys(sheet.tabs) as (keyof typeof sheet.tabs)[]) delete sheet.tabs[key];
	calendar.write = true;
	calendar.change.mockReset().mockResolvedValue({ ok: true });
	calendar.orchestras.mockReset().mockResolvedValue({ ok: true });
	saveSignup.mockReset().mockResolvedValue(undefined);
	withdrawSignup.mockReset().mockResolvedValue(undefined);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sign-ups', () => {
	const members = [member('mia@example.org', 'Mia Beispiel', 'Geige II'), member('ben@example.org', 'Ben', 'Flöte')];
	beforeEach(() => {
		data.access = { members, membersByEmail: new Map(members.map((each) => [each.email, each])) };
		data.signups = { byEvent: new Map([['k', [{ email: 'ben@example.org', name: 'Ben', answer: 'no', instrument: '', comment: 'krank' }]]]) };
	});

	it('are gone for a past date and while the feature is off', async () => {
		expect(await eventSignups(event('k', 'konzert', -1), undefined, signedIn())).toBeNull();
		features.signups = false;
		expect(await eventSignups(event('k', 'konzert', 2), undefined, signedIn())).toBeNull();
	});

	it('ask a stranger to sign in, and show a member counts without names or comments', async () => {
		const concert = event('k', 'konzert', 2);
		expect(await eventSignups(concert, undefined, stranger)).toEqual({ state: 'sign-in' });
		const shown = await eventSignups(concert, undefined, signedIn());
		expect(shown).toMatchObject({ state: 'ready', mine: null, seeAll: false, comments: [], seatingUrl: undefined });
		expect(JSON.stringify(shown)).not.toContain('Ben');
		expect(JSON.stringify(shown)).not.toContain('krank');
	});

	it('ask only members of its orchestras; the others can still answer', async () => {
		const mia = { ...member(MIA.email, MIA.name, 'Geige'), orchestras: ['A'] };
		data.access = { members: [mia], membersByEmail: new Map([[mia.email, mia]]) };
		const concert = event('k', 'konzert', 2);
		expect(await eventSignups(concert, 'B', signedIn())).toMatchObject({ state: 'ready', notAskedFor: 'B' });
		expect(await eventSignups(concert, 'A, B', signedIn())).toMatchObject({ notAskedFor: undefined });
		expect(await eventSignups(concert, undefined, signedIn())).toMatchObject({ notAskedFor: undefined });
		expect(await answerEvent('k', post({ answer: 'yes' }), signedIn())).toEqual({ signupSaved: true });
	});

	it('show names, comments and the seating plan with the right for it', async () => {
		expect(await eventSignups(event('k', 'konzert', 2), undefined, signedIn(['anmeldungen.sehen']))).toMatchObject({
			seeAll: true,
			comments: [{ name: 'Ben', comment: 'krank' }],
			seatingUrl: '/kalender/k/bestuhlung'
		});
	});

	it('save one click without touching instrument and comment, and drop an instrument nobody knows', async () => {
		event('k', 'konzert', 2);
		expect(await answerEvent('k', post({ answer: 'yes' }), signedIn())).toEqual({ signupSaved: true });
		expect(saveSignup).toHaveBeenLastCalledWith({ id: 'k', label: 'k · Tag 2' }, MIA, { answer: 'yes' });
		await answerEvent('k', post({ answer: 'maybe', instrument: 'Quatsch', comment: ' später ' }), signedIn());
		expect(saveSignup).toHaveBeenLastCalledWith(expect.anything(), MIA, { answer: 'maybe', instrument: '', comment: 'später' });
	});

	it('refuse an unknown answer, a past date and someone not signed in', async () => {
		event('old', 'konzert', -1);
		event('k', 'konzert', 2);
		expect(await answerEvent('k', post({ answer: 'klar' }), signedIn())).toMatchObject({ status: 400 });
		expect(await answerEvent('old', post({ answer: 'yes' }), signedIn())).toMatchObject({ status: 404 });
		expect(await withdrawAnswer('k', stranger)).toMatchObject({ status: 403 });
		expect(saveSignup).not.toHaveBeenCalled();
	});

	it('say when saving failed', async () => {
		event('k', 'konzert', 2);
		saveSignup.mockRejectedValue(new sheet.module.SheetLayoutError('x'));
		expect(await answerEvent('k', post({ answer: 'yes' }), signedIn())).toMatchObject({ status: 409, data: { signupError: t.signups.notSetUp } });
		withdrawSignup.mockRejectedValue(new Error('D1 down'));
		expect(await withdrawAnswer('k', signedIn())).toMatchObject({ status: 503 });
	});
});

describe('attendance', () => {
	const members = [member('mia@example.org', 'Mia Beispiel', 'Geige'), member('ben@example.org', 'Ben', 'Flöte')];
	const row = (email: string, present: boolean) => [email, { email, name: email, present }] as const;
	const library = { today, concertsById: new Map([['k', { sheet: { program: [{ pieceName: 'Moldau' }] }, program: [{ title: 'Die Moldau' }] }]]) } as unknown as Library;
	const plan = { byEvent: new Map([['p1', [{ pieceName: 'moldau' }]]]) } as never;
	beforeEach(() => {
		data.access = { members, membersByEmail: new Map(members.map((each) => [each.email, each])) };
		data.attendance = { byEvent: new Map([['p1', new Map([row('mia@example.org', true), row('ben@example.org', false)])]]) };
	});

	it('of a rehearsal shows only to those who take it, once it has begun', async () => {
		expect(await eventAttendance(event('p1', 'probe', 0), library, null, signedIn())).toBeNull();
		expect(await eventAttendance(event('p1', 'probe', 1), library, null, signedIn(['anwesenheit.erfassen']))).toBeNull();
		expect(await eventAttendance(event('p1', 'probe', 0), library, null, signedIn(['anwesenheit.erfassen']))).toMatchObject({ present: 1, of: 2, url: '/kalender/p1/anwesenheit' });
	});

	it('of a concert shows a member their own count, and the takers everyone, most missed first', async () => {
		const concert = event('k', 'konzert', 2, { rehearsalIds: ['p1', 'p2'] });
		expect(await eventAttendance(concert, library, plan, signedIn())).toEqual({ kind: 'concert', taken: 1, mine: { present: 1, of: 1 }, table: null });
		const all = await eventAttendance(concert, library, plan, signedIn(['anwesenheit.erfassen']));
		expect(all).toMatchObject({ table: { columns: ['Die Moldau'], rows: [{ name: 'Ben', present: 0 }, { name: 'Mia Beispiel', present: 1 }] } });
	});
});

describe("a rehearsal's note", () => {
	const planner = () => signedIn(['programme.bearbeiten']);
	const note = { done: 'Moldau', practise: 'Takt 40', next: 'Bolero' };

	it('shows its own once begun, and before that the one of the rehearsal before', async () => {
		const events = [event('p1', 'probe', -7), event('k', 'konzert', 1), event('p2', 'probe', 3)];
		data.notes.set('p1', { ...note, by: 'David', at: 'gestern' });
		expect(await eventRehearsalNote(events[0], events, signedIn())).toMatchObject({ note: { done: 'Moldau', at: 'gestern' }, canWrite: false, previous: null });
		expect(await eventRehearsalNote(events[2], events, planner())).toMatchObject({ note: null, canWrite: false, previous: { id: 'p1', note: { practise: 'Takt 40' } } });
		expect(await eventRehearsalNote(events[1], events, planner())).toBeNull();
	});

	it('is one row per rehearsal: saved, changed, and removed when emptied', async () => {
		event('p1', 'probe', 0);
		expect(await saveRehearsalNote('p1', post(note), planner())).toEqual({ rehearsalNoteSaved: true });
		expect(sheet.tabs.rehearsalNotes).toMatchObject([{ ...note, eventId: 'p1', by: 'Mia Beispiel', at: today }]);
		// A second row entered by hand goes with the next save.
		sheet.tabs.rehearsalNotes!.push({ eventId: 'p1', done: 'alt' });
		await saveRehearsalNote('p1', post({ ...note, next: 'Egmont' }), planner());
		expect(sheet.tabs.rehearsalNotes).toMatchObject([{ next: 'Egmont', eventId: 'p1' }]);
		await saveRehearsalNote('p1', post({ done: '', practise: ' ', next: '' }), planner());
		expect(sheet.tabs.rehearsalNotes).toEqual([]);
	});

	it('is refused before the rehearsal, without the right, and when too long (keeping the text)', async () => {
		event('p1', 'probe', 0);
		event('p2', 'probe', 2);
		expect(await saveRehearsalNote('p2', post(note), planner())).toMatchObject({ status: 404 });
		await expect(saveRehearsalNote('p1', post(note), signedIn())).rejects.toMatchObject({ status: 403 });
		const long = 'x'.repeat(1500);
		expect(await saveRehearsalNote('p1', post({ ...note, done: long }), planner())).toMatchObject({ status: 400, data: { rehearsalNoteValues: { done: long } } });
	});
});

describe('changing a date', () => {
	const planner = (own?: string[]) => signedIn(['termine.planen'], own && new Map([['termine.planen' as Right, own]]));
	const [first, second] = config.orchestras;
	const fields = { type: 'konzert', title: 'Adventskonzert', date: '2026-12-22', time: '19:00', end: '21:00' };

	it('offers the form to planners only, also for dates whose name leaves open what they are', () => {
		expect(dateForm(event('k', 'konzert', 2), [], undefined, signedIn())).toBeNull();
		expect(dateForm(event('s', 'sonstiges', 2), [], undefined, planner())).toMatchObject({ types: ['konzert', 'probe', 'generalprobe', 'sonstiges'] });
		expect(dateForm(event('k', 'konzert', 2), [], undefined, planner())).toMatchObject({ writable: true, concerts: [] });
	});

	it('lets a rehearsal move to an upcoming concert, or stay with its own past one', () => {
		const events = [event('old', 'konzert', -30), event('own', 'konzert', -1), event('next', 'konzert', 9)];
		const form = dateForm(event('p', 'probe', -2, { concertId: 'own' }), events, undefined, planner());
		expect(form?.concerts.map((concert) => concert.id)).toEqual(['own', 'next']);
	});

	it('keeps a concert a concert, and leaves the calendar alone when it may not write', async () => {
		event('k', 'konzert', 2, { title: 'Herbstkonzert' });
		expect(await saveDate('k', post({ ...fields, type: 'probe' }), planner())).toMatchObject({ status: 400, data: { eventError: t.calendar.add.problems.type } });
		calendar.write = false;
		expect(await saveDate('k', post(fields), planner())).toMatchObject({ status: 503, data: { eventValues: { title: 'Adventskonzert' } } });
		expect(calendar.change).not.toHaveBeenCalled();
	});

	it('makes a concert of a date from the Google Calendar, and keeps an end days later', async () => {
		event('s', 'sonstiges', 2, { title: 'Sommerfest', start: '2026-12-22', end: '2026-12-25', allDay: true });
		calendar.change.mockResolvedValue({ ok: true });
		expect(await saveDate('s', post({ type: 'konzert', title: 'Sommerfest', date: '2026-12-22' }), planner())).toEqual({ eventSaved: true });
		const change = { summary: 'Sommerfest', extendedProperties: { shared: { art: 'konzert' } } };
		expect(calendar.change).toHaveBeenLastCalledWith('s', { ...change, location: '' });
		await saveDate('s', post({ type: 'konzert', title: 'Sommerfest', date: '2026-12-23' }), planner());
		expect(calendar.change).toHaveBeenLastCalledWith('s', expect.objectContaining({ ...change, start: { date: '2026-12-23' } }));
	});

	it('removes only what the event has, and passes on why Google said no', async () => {
		calendar.change.mockResolvedValue({ ok: true });
		event('k', 'konzert', 2, { title: 'Herbstkonzert' });
		await saveDate('k', post({ ...fields, start: '19:00' }), planner());
		expect(calendar.change.mock.lastCall?.[1]).not.toHaveProperty('extendedProperties');
		event('k', 'konzert', 2, { title: 'Fest', keptType: 'konzert' });
		await saveDate('k', post({ ...fields, start: '19:00' }), planner());
		expect(calendar.change).toHaveBeenLastCalledWith('k', expect.objectContaining({ extendedProperties: { shared: { art: null } } }));
		calendar.change.mockResolvedValue({ ok: false, reason: 'rejected', detail: '400: Invalid Value' });
		expect(await saveDate('k', post({ ...fields, start: '19:00' }), planner())).toMatchObject({ status: 400, data: { eventError: expect.stringContaining('400: Invalid Value') } });
	});

	it('does not move a date to an orchestra the planner has no say in (#305)', async () => {
		event('p', 'probe', 2);
		expect(await saveDate('p', post({ ...fields, type: 'probe', orchestra: second }), planner([first]))).toMatchObject({ status: 403 });
		expect(await saveOrchestras('p', post({ orchestra: second }), planner([first]))).toMatchObject({ status: 403 });
	});

	it('saves a rehearsal’s orchestras as configured, never none', async () => {
		event('p', 'probe', -2);
		expect(orchestraChoice(byId.get('p')!, first, planner())).toMatchObject({ current: [first], canChange: true });
		expect(await saveOrchestras('p', post({ orchestra: 'Fremde' }), planner())).toMatchObject({ status: 400 });
		expect(await saveOrchestras('p', post({ orchestra: [second, first] }), planner())).toEqual({ orchestrasSaved: true });
		expect(calendar.orchestras).toHaveBeenCalledWith('p', expect.objectContaining({ orchestras: `${first}, ${second}` }));
	});
});
