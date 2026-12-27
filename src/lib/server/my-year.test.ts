import { beforeEach, describe, expect, it, vi } from 'vitest';

/** /rueckblick (#592): whose data is read, and what counts as having been there. */

const mia = { email: 'mia@x.org', name: 'Mia', orchestras: [] };
const state = {
	today: '2026-12-24',
	answers: {} as Record<string, string> | null,
	ticks: new Map<string, Map<string, { present: boolean }>>(),
	attendanceOn: true,
	practiceOn: true
};
const practiceOf = vi.fn(async (_email: string) => [{ day: '2026-11-02', seconds: 1800 }]);
const event = (id: string, type: string, day: string, past = true) => ({ id, type, past, start: day, allDay: true });
const events = [
	event('konzert', 'konzert', '2026-11-07'),
	event('probe1', 'probe', '2026-10-01'),
	event('probe2', 'generalprobe', '2026-11-06'),
	event('fahrt', 'sonstiges', '2026-06-01'),
	event('bald', 'konzert', '2026-12-30', false)
];
const concert = (id: string) => ({ id, title: id, dateKey: '2026-11-07', label: null, orchestras: [], program: [{ title: 'Egmont', pieceId: 'p1' }] });
const library = {
	today: state.today,
	concerts: [{ ...concert('konzert'), event: { past: true } }],
	pieces: [],
	piecesById: new Map([['p1', { composer: 'Beethoven' }]]),
	concertsById: new Map([['konzert', concert('konzert')], ['bald', concert('bald')]]),
	schedule: { ok: true as const, events }
};

vi.mock('./library.ts', async (original) => ({
	...(await original<typeof import('./library.ts')>()),
	getLibrary: async () => library,
	shownDates: async () => () => true
}));
vi.mock('./members.ts', () => ({ today: () => state.today }));
vi.mock('./env.ts', async (original) => ({ ...(await original<typeof import('./env.ts')>()), isOn: () => state.attendanceOn, orchestra: () => ({ cover: { field: '#f3c50b', ink: '#0b0b0a' }, colours: { dark: '#e6b422' } }) }));
vi.mock('./feedback.ts', () => ({ feedbackUser: (locals: App.Locals) => (locals.access.member ? locals.access.user : null) }));
vi.mock('./signups.ts', () => ({ myAnswers: async () => state.answers }));
vi.mock('./repertoire.ts', async (original) => ({
	...(await original<typeof import('./repertoire.ts')>()),
	getAccessList: async () => ({ membersByEmail: new Map([[mia.email, mia]]) }),
	getAttendance: async () => ({ byEvent: state.ticks })
}));
vi.mock('./db/index.ts', () => ({ getStore: () => ({ practiceOn: async () => state.practiceOn, practiceOf }) }));

const { myYearView, offeredYear } = await import('./my-year.ts');

const signedIn = { access: { user: { email: 'Mia@x.org', name: 'Mia' }, member: true } } as unknown as App.Locals;
const stranger = { access: { user: null, member: false } } as unknown as App.Locals;

beforeEach(() => {
	state.today = '2026-12-24';
	state.answers = { konzert: 'yes', probe1: 'yes', probe2: 'no', fahrt: 'yes', bald: 'yes' };
	state.ticks = new Map();
	state.attendanceOn = state.practiceOn = true;
	practiceOf.mockClear();
});

describe('the look back', () => {
	it('counts past concerts and rehearsals the member said yes to', async () => {
		const { years, look } = await myYearView(signedIn, null);
		expect(years).toEqual([2026]);
		expect(look?.concerts.map(({ concert }) => concert.id)).toEqual(['konzert']);
		expect(look?.debuts.map((item) => item.composer)).toEqual(['Beethoven']);
		expect(look?.rehearsals).toBe(1);
	});

	it('goes by the list ticked at a date over the answer', async () => {
		state.ticks = new Map([
			['probe1', new Map([['paul@x.org', { present: true }]])],
			['probe2', new Map([['mia@x.org', { present: true }]])]
		]);
		const { look } = await myYearView(signedIn, null);
		expect(look?.rehearsals).toBe(1);
		expect(look?.months[9].rehearsals).toBe(0);
		expect(look?.months[10].rehearsals).toBe(1);
	});

	it('reads only the member’s own practice time, and none when it is off', async () => {
		expect((await myYearView(signedIn, null)).look?.practice?.seconds).toBe(1800);
		expect(practiceOf.mock.calls).toEqual([['mia@x.org']]);
		state.practiceOn = false;
		expect((await myYearView(signedIn, null)).look?.practice).toBeUndefined();
	});

	it('is empty for someone new, and closed without signing in', async () => {
		state.answers = null;
		state.practiceOn = false;
		expect(await myYearView(signedIn, null)).toMatchObject({ years: [], look: null });
		await expect(myYearView(stranger, null)).rejects.toMatchObject({ status: 403 });
	});
});

describe('the offer on the start page', () => {
	const offered = (answers: Record<string, string> | null) => offeredYear(library as never, answers as never);

	it('is there around New Year, for a yes to a date that has passed', () => {
		expect(offered(state.answers)).toBe(2026);
		expect(offered({ bald: 'yes', probe2: 'no' })).toBeNull();
		expect(offered(null)).toBeNull();
		state.today = '2026-11-24';
		expect(offered(state.answers)).toBeNull();
	});
});
