import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_ON } from '#lib/features.ts';
import type { Right } from '#lib/access/access.ts';

/** "Zu erledigen" and the tab counts (#482): each person sees only what they may act on, and one failing store never empties the list. */

const today = '2026-12-20';
const features = { ...ALL_ON };
const data = {
	feedback: null as unknown,
	access: null as unknown,
	newcomers: [] as unknown[],
	loans: null as unknown,
	attendance: null as unknown,
	scans: null as unknown,
	schedule: { ok: false } as unknown,
	polls: vi.fn(),
	kummer: vi.fn(),
	lending: vi.fn(),
	duties: vi.fn(),
	album: vi.fn(),
	website: vi.fn()
};
const getFeedback = vi.fn(async () => data.feedback);
vi.mock('./repertoire.ts', () => ({
	getFeedback: () => getFeedback(),
	getAccessList: async () => data.access,
	getLoans: async () => data.loans,
	getAttendance: async () => data.attendance,
	getScanTasks: async () => data.scans
}));
vi.mock('./env.ts', () => ({ features: () => features }));
vi.mock('./library.ts', () => ({ getLibrary: async () => ({}), orchestraOf: (_library: unknown, event: { orchestra?: string }) => event.orchestra }));
vi.mock('./duties.ts', () => ({ DUTY_RIGHT: 'dienste.verwalten', dutyStore: () => data.duties() }));
vi.mock('./lending.ts', () => ({ LENDING_RIGHT: 'instrumente.verwalten', lendingStore: () => data.lending() }));
vi.mock('./album.ts', () => ({ ALBUM_RIGHT: 'fotos.freigeben', albumStore: () => data.album() }));
vi.mock('./polls.ts', () => ({ unansweredPolls: () => data.polls() }));
vi.mock('./kummer.ts', () => ({ unreadKummer: () => data.kummer() }));
vi.mock('./website-gaps.ts', () => ({ websiteGaps: () => data.website() }));
vi.mock('./newcomers.ts', () => ({ waitingNewcomers: async () => data.newcomers }));
vi.mock('./schedule.ts', () => ({ getSchedule: async () => data.schedule }));

const { countsByPage, openItems, openWork } = await import('./todo.ts');

const member = (rights: string[] = [], scopes?: Map<Right, string[]>) =>
	({ auth: 'on', access: { user: { email: 'Mia@example.org', name: 'Mia' }, member: true, rights: new Set(['ansehen', ...rights]), scopes } }) as unknown as App.Locals;

const report = (status: string, more = {}) => ({ status, pieceName: 'Egmont', kind: 'pages', part: 'Geige I', comment: '', reportedAt: '2026-12-01', assignee: '', ...more });
const rehearsal = (id: string, daysUntil: number, more = {}) => ({ id, type: 'probe', displayTitle: `Probe ${id}`, past: daysUntil < 0, daysUntil, start: '2026-12-15T18:00:00Z', ...more });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T12:00:00Z`) });
	Object.assign(features, ALL_ON);
	getFeedback.mockClear();
	Object.assign(data, { feedback: null, access: null, newcomers: [], loans: null, attendance: null, scans: null, schedule: { ok: false } });
	data.polls.mockReset().mockResolvedValue([]);
	data.website.mockReset().mockResolvedValue(null);
	data.kummer.mockReset().mockResolvedValue({ answers: 0, inbox: 0 });
	for (const store of [data.lending, data.duties, data.album]) store.mockReset().mockResolvedValue(null);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a member without duties', () => {
	it('has nothing waiting, and costs no read of the reports', async () => {
		expect(await openWork(member())).toBeNull();
		expect(await openItems(member())).toEqual([]);
		expect(getFeedback).not.toHaveBeenCalled();
	});

	it('sees the polls to answer and answers to their Kummerkasten messages', async () => {
		data.polls.mockResolvedValue([{ id: 'p1', title: 'Probenwochenende', deadline: '2026-12-24' }]);
		data.kummer.mockResolvedValue({ answers: 2, inbox: 0 });
		expect(await openWork(member())).toMatchObject({ polls: 1, pollsUrl: '/termine/p1', kummerAnswers: 2, reports: 0 });
		expect((await openItems(member())).map((item) => [item.kind, item.href])).toEqual([
			['poll', '/termine/p1'],
			['kummerAnswers', '/kummerkasten?ansicht=meine']
		]);
	});

	it('goes to the list when several polls wait', async () => {
		data.polls.mockResolvedValue([{ id: 'p1', title: 'A' }, { id: 'p2', title: 'B' }]);
		expect((await openWork(member()))?.pollsUrl).toBe('/termine');
	});
});

describe('who looks after the music', () => {
	const librarian = () => member(['stuecke.bearbeiten']);

	beforeEach(() => {
		data.feedback = {
			reports: [report('open'), report('done'), report('scan', { assignee: 'mia@example.org' }), report('scan', { assignee: 'ben@example.org' })],
			wishes: [{ kind: 'feature', status: 'open', title: 'Finlandia', submittedAt: '2026-12-02' }]
		};
		data.loans = { loans: [{ pieceName: 'Moldau', from: 'Verlag', dueAt: '2026-12-22', returned: false }, { pieceName: 'Bolero', from: 'Verlag', dueAt: '2027-06-01', returned: false }] };
		data.scans = new Map([['f1', { assignee: 'mia@example.org', done: false }], ['f2', { assignee: 'mia@example.org', done: true }], ['f3', { assignee: 'ben@example.org', done: false }]]);
	});

	it('counts open reports, music due soon, and only their own scans', async () => {
		expect(await openWork(librarian())).toMatchObject({ reports: 1, loans: 1, scans: 2, gapScans: 1, wishes: 0, requests: 0 });
	});

	it('lists each with the page where it is done', async () => {
		expect((await openItems(librarian())).map((item) => [item.kind, item.title === 'Moldau' || item.title === 'Egmont' ? item.title : item.count, item.href])).toEqual([
			['report', 'Egmont', '/meldungen'],
			['loan', 'Moldau', '/leihmaterial'],
			['scans', 1, '/fehlende-stimmen?meine'],
			['scans', 1, '/meldungen?ansicht=scannen&meine']
		]);
	});

	it('hears nothing of rented music while that part of the app is off', async () => {
		features.loans = false;
		expect((await openWork(librarian()))?.loans).toBe(0);
	});

	it('is read once per request, for the counts and the list', async () => {
		const locals = librarian();
		await Promise.all([openWork(locals), openItems(locals)]);
		expect(getFeedback).toHaveBeenCalledTimes(1);
	});
});

it('shows ideas for the app, access requests and requests to play along to admins only, and leaves piece wishes to the planning', async () => {
	data.feedback = {
		reports: [report('open')],
		wishes: [
			{ kind: 'piece', status: 'open', title: 'Finlandia', submittedAt: '2026-12-02' },
			{ kind: 'feature', status: 'open', title: 'Metronom', submittedAt: '2026-12-02' }
		]
	};
	data.access = { requests: [{ email: 'neu@example.org', name: '', requestedAt: '2026-12-03' }] };
	data.newcomers = [{ name: 'Nele', instrument: 'Fagott', orchestra: '', askedAt: '2026-12-04T10:00:00Z' }];
	expect(await openWork(member(['mitglieder.verwalten']))).toMatchObject({ wishes: 1, requests: 1, newcomers: 1, reports: 0 });
	expect(await openItems(member(['mitglieder.verwalten']))).toContainEqual({ kind: 'newcomer', title: 'Nele', detail: 'Fagott', date: '2026-12-04', href: '/admin/mitspielen' });
	expect((await openItems(member(['mitglieder.verwalten']))).map((item) => item.title)).toEqual(['neu@example.org', 'Nele', 'Metronom']);
});

describe('attendance', () => {
	beforeEach(() => {
		data.attendance = { byEvent: new Map([['taken', new Map([['a', {}]])]]) };
		data.schedule = { ok: true, events: [rehearsal('old', -20), rehearsal('open/1', -5, { orchestra: 'EO' }), rehearsal('taken', -3), rehearsal('A', -2, { orchestra: 'A' }), rehearsal('next', 2), { ...rehearsal('k', -1), type: 'konzert' }] };
	});

	it('asks for the last two weeks’ rehearsals without a list, oldest first', async () => {
		expect(await openWork(member(['anwesenheit.erfassen']))).toMatchObject({ attendance: 2, attendanceUrl: '/kalender/open%2F1/anwesenheit' });
	});

	it('asks only for the orchestras the person takes it for (#305)', async () => {
		const locals = member(['anwesenheit.erfassen'], new Map([['anwesenheit.erfassen' as Right, ['A']]]));
		expect((await openItems(locals)).map((item) => item.title)).toEqual(['Probe A']);
	});
});

describe('instruments, duties and photos', () => {
	const rights = ['instrumente.verwalten', 'dienste.verwalten', 'fotos.freigeben'];

	it('wait for those who look after them', async () => {
		data.lending.mockResolvedValue({
			loans: async () => [{ instrumentId: 'v1', name: 'Paul', from: '2026-01-01', due: '2026-12-01' }, { instrumentId: 'gone', name: 'Ben', from: '2026-01-01', due: '2026-12-01' }],
			instruments: async () => [{ id: 'v1', kind: 'Violine', size: '3/4' }]
		});
		data.duties.mockResolvedValue({ slots: async () => [{ id: 's1', eventId: 'k', eventDay: '2026-12-22', eventTitle: 'Konzert', needed: 2 }], takes: async () => [] });
		data.album.mockResolvedValue({ pendingCount: async () => 3 });
		expect(await openWork(member(rights))).toMatchObject({ instruments: 1, duties: 1, photos: 3 });
		expect((await openItems(member(rights))).map((item) => [item.kind, item.href])).toEqual([
			['instrument', '/leihinstrumente/v1'],
			['duty', '/kalender/k/dienste'],
			['photo', '/fotos/freigabe']
		]);
		expect(await openWork(member())).toBeNull();
	});

	it('include a wish to keep an instrument longer, however far off its date (#549)', async () => {
		data.lending.mockResolvedValue({
			loans: async () => [{ instrumentId: 'v1', name: 'Mia', from: '2026-01-01', due: '2027-12-01', wish: { due: '2028-07-15', at: '2026-12-01T10:00:00Z' } }],
			instruments: async () => [{ id: 'v1', kind: 'Horn' }]
		});
		expect((await openItems(member(rights))).map((item) => [item.kind, item.title, item.detail])).toEqual([['instrument', 'Horn', expect.stringContaining('Mia möchte es länger behalten')]]);
	});

	it('leave the rest standing when their store fails', async () => {
		for (const store of [data.lending, data.duties, data.album]) store.mockRejectedValue(new Error('D1 down'));
		data.kummer.mockRejectedValue(new Error('D1 down'));
		data.polls.mockResolvedValue([{ id: 'p1', title: 'Probenwochenende' }]);
		expect(await openWork(member(rights))).toMatchObject({ polls: 1, instruments: 0, duties: 0, photos: 0, kummerAnswers: 0 });
	});
});

it('asks for what the website lacks about a concert soon, and goes to the first field (#640)', async () => {
	data.website.mockResolvedValue([{ id: 'k', title: 'Frühjahrskonzert', day: '2027-01-20', missing: [{ gap: 'text', href: '/kalender/k?website=textDe' }, { gap: 'admission', href: '/x' }] }]);
	expect((await openWork(member()))?.website).toBe(1);
	expect(await openItems(member())).toEqual([{ kind: 'website', title: 'Frühjahrskonzert', detail: 'Text, Eintritt', date: '2027-01-20', href: '/kalender/k?website=textDe' }]);
});

it('puts scans on the page they are done on, and leaves out pages with nothing open', () => {
	const none = { reports: 0, wishes: 0, requests: 0, newcomers: 0, loans: 0, instruments: 0, duties: 0, website: 0, photos: 0, greetings: 0, attendance: 0, polls: 0, scans: 0, gapScans: 0, kummerAnswers: 0, kummerInbox: 0 };
	expect(countsByPage({ ...none, reports: 1, scans: 3, gapScans: 2, kummerAnswers: 1, kummerInbox: 1 })).toEqual({ '/meldungen': 2, '/fehlende-stimmen': 2, '/kummerkasten': 2 });
	expect(countsByPage(none)).toEqual({});
	expect(countsByPage(null)).toEqual({});
});
