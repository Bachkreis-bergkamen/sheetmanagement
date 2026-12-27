import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** The forms on Meine Noten (#483): which part is played at a concert or in a piece, and the instruments picked. */

const sheet = fakeSheet();
const saveSignup = vi.fn();
const mia = { email: 'mia@x.org', name: 'Mia', instrument: 'Geige I & II', orchestras: [] };
const state = { answer: null as { email: string; answer: string } | null };
const concert = (id: string, dateKey: string) => ({
	id,
	title: id,
	dateKey,
	orchestras: [],
	sheet: { title: id, ref: `${id} (2027)` },
	program: [{ pieceId: 'p1', title: 'Egmont' }],
	event: { past: dateKey < '2027-01-10' }
});
const concerts = [concert('Frühjahr', '2027-04-01'), concert('Herbst', '2026-10-01')];
const event = (id: string, past: boolean) => ({ id, type: 'konzert', past, displayTitle: id, date: { long: '1. April' } });

vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/members.ts', () => ({ today: () => '2027-01-10' }));
vi.mock('#lib/server/auth/index.ts', () => ({ requireRight: () => {} }));
vi.mock('#lib/server/feedback.ts', () => ({ feedbackUser: (locals: App.Locals) => (locals.access.member ? locals.access.user : null), formText: () => '' }));
vi.mock('#lib/server/signups.ts', () => ({
	saveSignup: (...args: unknown[]) => saveSignup(...args),
	signupsIfOn: async () => ({ byEvent: new Map([['Frühjahr', state.answer ? [state.answer] : []]]) })
}));
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: new Map([[mia.email, mia]]) }) }));
vi.mock('#lib/server/my-concerts.ts', () => ({ programFor: (one: (typeof concerts)[number]) => one.program }));
vi.mock('#lib/server/library.ts', () => ({
	isPastConcert: (one: { dateKey: string }, today: string) => one.dateKey < today,
	getLibrary: async () => ({
		today: '2027-01-10',
		concertsById: new Map(concerts.map((one) => [one.id, one])),
		piecesById: new Map([
			['p1', { id: 'p1', sheet: { title: 'Egmont-Ouvertüre' } }],
			['p2', { id: 'p2', sheet: { title: 'Finlandia' } }]
		]),
		schedule: { ok: true, byId: new Map([event('Frühjahr', false), event('Herbst', true)].map((one) => [one.id, one])) }
	})
}));

const { pickConcertPart, pickPiecePart } = await import('./picks.ts');
const { saveInstruments } = await import('./instruments.ts');
const { gapFor } = await import('./view.ts');

const signedIn = { auth: 'on', access: { user: { email: 'Mia@x.org', name: 'Mia' }, member: true } } as unknown as App.Locals;
const stranger = { auth: 'on', access: { user: null, member: false } } as unknown as App.Locals;
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const picks = () => (sheet.tabs.partAssignments ?? []).map(({ who, part, piece, concert }) => ({ who, part, piece, concert }));

beforeEach(() => {
	state.answer = null;
	saveSignup.mockReset().mockResolvedValue(undefined);
	delete sheet.tabs.partAssignments;
	sheet.tabs.members = [{ email: 'mia@x.org', name: 'Mia', instrument: 'Geige' }];
});

describe('the part for a whole concert', () => {
	it('without an answer is only remembered, never a Zusage (#505)', async () => {
		expect(await pickConcertPart(signedIn, post({ konzert: 'Frühjahr', instrument: 'Geige II' }))).toEqual({ partSaved: 'Frühjahr', partAnswered: false });
		expect(saveSignup).not.toHaveBeenCalled();
		expect(picks()).toEqual([{ who: 'mia@x.org', part: 'Geige II', piece: '', concert: 'Frühjahr (2027)' }]);
	});

	it('goes with the answer when there is one, which stays as it was', async () => {
		state.answer = { email: 'mia@x.org', answer: 'maybe' };
		expect(await pickConcertPart(signedIn, post({ konzert: 'Frühjahr', instrument: 'Geige II' }))).toEqual({ partSaved: 'Frühjahr', partAnswered: true });
		expect(saveSignup).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'Frühjahr' }), expect.anything(), { answer: 'maybe', instrument: 'Geige II' });
	});

	it('is refused for a part that is not theirs, a past concert and strangers', async () => {
		expect(await pickConcertPart(signedIn, post({ konzert: 'Frühjahr', instrument: 'Viola' }))).toMatchObject({ status: 400 });
		expect(await pickConcertPart(signedIn, post({ konzert: 'Herbst', instrument: 'Geige I' }))).toMatchObject({ status: 404 });
		expect(await pickConcertPart(stranger, post({ konzert: 'Frühjahr', instrument: 'Geige I' }))).toMatchObject({ status: 403, data: { partError: t.signups.signInNeeded } });
		expect(picks()).toEqual([]);
	});
});

describe('the part in one piece', () => {
	it('is kept for that piece, and replaced by the next pick', async () => {
		await pickPiecePart(signedIn, post({ konzert: 'Frühjahr', stueck: 'p1', instrument: 'Geige I' }));
		expect(await pickPiecePart(signedIn, post({ konzert: 'Frühjahr', stueck: 'p1', instrument: 'Geige II' }))).toEqual({ piecePartSaved: 'p1' });
		expect(picks()).toEqual([{ who: 'mia@x.org', part: 'Geige II', piece: 'Egmont-Ouvertüre', concert: 'Frühjahr (2027)' }]);
	});

	it('is refused for a piece not on the programme and for a past concert', async () => {
		expect(await pickPiecePart(signedIn, post({ konzert: 'Frühjahr', stueck: 'p2', instrument: 'Geige I' }))).toMatchObject({ status: 404 });
		expect(await pickPiecePart(signedIn, post({ konzert: 'Herbst', stueck: 'p1', instrument: 'Geige I' }))).toMatchObject({ status: 404 });
	});
});

describe('the instruments', () => {
	const picked = () => {
		const form = new FormData();
		form.set('instrument', 'Viola');
		return form;
	};

	it('go into the member list for members only', async () => {
		expect(await saveInstruments(stranger, picked())).toBe('Bratsche');
		expect(sheet.tabs.members![0].instrument).toBe('Geige');
		expect(await saveInstruments(signedIn, picked())).toBe('Bratsche');
		expect(sheet.tabs.members![0].instrument).toBe('Bratsche');
	});

	it('need at least one, and one the app knows', async () => {
		expect(await saveInstruments(signedIn, new FormData())).toBeNull();
		expect(await saveInstruments(signedIn, formData({ instrument: 'Nasenflöte' }))).toBeNull();
		expect(sheet.tabs.members![0].instrument).toBe('Geige');
	});
});

describe('the part to upload where one is missing', () => {
	const flutes = [{ instrument: 'Flöte', numbers: [1] }];

	it('is the missing one, with its number', () => {
		expect(gapFor({ status: 'missing', voices: flutes }, { instrument: 'Flöte', numbers: [] })).toEqual({ instrument: 'Flöte', number: 1 });
	});

	it('is none for a part that is there', () => {
		expect(gapFor({ status: 'ok', voices: flutes }, { instrument: 'Flöte', numbers: [] })).toBeUndefined();
	});
});
