import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import type { Library } from '#lib/server/library.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

/** /scan-wunsch: what a member may wish for, checked against the archive and not the form. */

const part = (id: string, label: string, instrument: string, numbers: number[] = [], status = 'ok') => ({ id, label, status, section: '', kind: 'stimme', instruments: [instrument], voices: [{ instrument, numbers }] });
/** "Stimme 2" of a flexible arrangement; without a key it's as it sounds. */
const flexPart = (id: string, number: number, key?: string, status = 'ok') => ({ ...part(id, `Stimme ${number}`, 'Stimme', [], status), instruments: [], voices: [], flex: { numbers: [number], key } });
const pieces = [
	{ id: 'egmont', title: 'Egmont', composer: 'Beethoven', detail: { parts: [part('f1', 'Bratsche', 'Viola'), part('f2', 'Kontrabass', 'Kontrabass', [], 'missing'), part('f3', 'Klarinette I & II in B', 'Klarinette', [1, 2])] } },
	{ id: 'tanz', title: 'Ungarischer Tanz' },
	{ id: 'tedeum', title: 'Te Deum', detail: { parts: [flexPart('s1', 1, 'B'), flexPart('s2', 2), flexPart('s3', 3, 'Es', 'missing'), { ...flexPart('s4', 4, 'C'), voices: [{ instrument: 'Viola', numbers: [] }] }] } },
	{ id: 'finlandia', title: 'Finlandia', composer: 'Sibelius', detail: { parts: [part('f4', 'Kontrabass', 'Kontrabass', [], 'empty'), part('f5', 'Flöte II', 'Flöte', [2], 'missing')] } }
];
let uploads = true;
let plays = 'Kontrabass';
const waiting: { pieceId: string; part: string }[] = [];
const library = { today: '2026-12-24', concerts: [{ program: [{ pieceId: 'finlandia' }] }], pieces, piecesById: new Map(pieces.map((piece) => [piece.id, piece])) } as unknown as Library;
const reports: Record<string, unknown>[] = [];
const add = vi.fn();
const mia = { email: 'mia@example.org', name: 'Mia' };

vi.mock('./library.ts', () => ({ getLibrary: async () => library, isPastConcert: () => false }));
vi.mock('./repertoire.ts', () => ({
	getFeedback: async () => ({ tables: { reports: {} }, reports }),
	getMusicConfig: async () => config,
	getAccessList: async () => ({ membersByEmail: new Map([[mia.email, { instrument: plays }]]) })
}));
vi.mock('./piece-folder.ts', () => ({ takesParts: (piece: { detail?: unknown }) => !!piece.detail }));
vi.mock('./offers.ts', () => ({ offersOn: () => uploads, ownOffers: async () => [], waitingOffers: async () => waiting }));
vi.mock('./sheet-writes.ts', () => ({ SheetLayoutError: class extends Error {} }));
vi.mock('./feedback.ts', () => ({
	feedbackUser: (locals: { user?: unknown }) => locals.user ?? null,
	formText: (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max),
	addScanWish: (...args: unknown[]) => add(...args)
}));

const { scanWishView, sendScanWish } = await import('./scan-wishes.ts');

const member = { user: mia } as unknown as App.Locals;
const guest = {} as App.Locals;
const send = (fields: FormFields, locals = member) => sendScanWish(locals, new Request('http://app/scan-wunsch', { method: 'POST', body: formData(fields) }));

beforeEach(() => {
	reports.length = 0;
	waiting.length = 0;
	uploads = true;
	plays = 'Kontrabass';
	add.mockReset().mockResolvedValue(true);
});

describe('sending a wish', () => {
	it('needs someone signed in', async () => {
		expect(await send({ title: 'Bolero' }, guest)).toMatchObject({ status: 403 });
		expect(add).not.toHaveBeenCalled();
	});

	it('takes a whole piece the archive lacks, with its composer', async () => {
		expect(await send({ title: ' Bolero ', composer: 'Ravel', comment: 'roter Ordner' })).toEqual({ wished: 'new' });
		expect(add).toHaveBeenCalledWith(mia, { kind: 'newPiece', pieceId: '', pieceName: 'Bolero – Ravel', part: '', fileId: '', comment: 'roter Ordner' });
		expect(await send({ title: ' ' })).toMatchObject({ status: 400, data: { message: t.scanWish.titleMissing } });
	});

	it('takes a missing part, and names the placeholder that says so', async () => {
		await send({ pieceId: 'egmont', instrument: 'Horn', number: '2' });
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ kind: 'missing', pieceName: 'Egmont', part: 'Horn II', fileId: '' }));
		await send({ pieceId: 'egmont', instrument: 'Kontrabass' });
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ part: 'Kontrabass', fileId: 'f2' }));
		await send({ pieceId: 'egmont', instrument: 'Partitur' });
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ part: 'Partitur' }));
		await send({ pieceId: 'egmont', instrument: 'Klarinette', number: '3' });
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ part: 'Klarinette III' }));
	});

	it('takes a numbered voice in one key, only of a flexible arrangement', async () => {
		const wish = (number: string, voiceKey: string, pieceId = 'tedeum') => send({ pieceId, instrument: 'Stimme', number, voiceKey });
		await wish('2', 'B');
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ kind: 'missing', part: 'Stimme 2 in B', fileId: '' }));
		await wish('3', 'Es');
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ part: 'Stimme 3 in Es', fileId: 's3' }));
		// Only written for the violas: whoever else reads in C still lacks it.
		await wish('4', 'C');
		expect(add).toHaveBeenLastCalledWith(mia, expect.objectContaining({ part: 'Stimme 4 in C' }));
		add.mockClear();
		expect(await wish('2', 'C')).toMatchObject({ status: 400, data: { message: t.scanWish.hasPart('Stimme 2 in C') } });
		expect(await wish('2', '')).toMatchObject({ status: 400, data: { message: t.scanWish.voiceNeeded } });
		expect(await wish('7', 'C')).toMatchObject({ status: 400, data: { message: t.scanWish.voiceNeeded } });
		expect(await wish('2', 'B', 'egmont')).toMatchObject({ status: 400, data: { message: t.scanWish.partNeeded } });
		expect(add).not.toHaveBeenCalled();
	});

	it('refuses a part that is there, no part, and an unknown piece', async () => {
		expect(await send({ pieceId: 'egmont', instrument: 'Viola' })).toMatchObject({ status: 400, data: { message: t.scanWish.hasPart('Bratsche') } });
		expect(await send({ pieceId: 'egmont', instrument: 'Klarinette', number: '2' })).toMatchObject({ status: 400 });
		expect(await send({ pieceId: 'egmont', instrument: 'Kazoo' })).toMatchObject({ status: 400, data: { message: t.scanWish.partNeeded } });
		expect(await send({ pieceId: 'weg', instrument: 'Viola' })).toMatchObject({ status: 400 });
		expect(add).not.toHaveBeenCalled();
	});

	it('asks for all of a piece without any music, and says when it is wished for already', async () => {
		add.mockResolvedValue(false);
		expect(await send({ pieceId: 'tanz' })).toEqual({ wished: 'already' });
		expect(add).toHaveBeenCalledWith(mia, expect.objectContaining({ kind: 'newPiece', pieceId: 'tanz', part: '' }));
	});
});

describe('the page', () => {
	const view = (query: string, locals = member) => scanWishView(locals, new URL(`http://app/scan-wunsch${query}`));

	it('shows a member their own wishes only, and guests none', async () => {
		const row = { pieceId: 'egmont', pieceName: 'Egmont', part: 'Viola', status: 'scan', note: '', reportedAt: '2026-12-20', row: 2 };
		reports.push(
			{ ...row, id: 'r1', kind: 'missing', reportedBy: 'Mia <mia@example.org>' },
			{ ...row, id: 'r2', kind: 'missing', reportedBy: 'Ben <ben@example.org>' },
			{ ...row, id: 'r3', kind: 'pages', reportedBy: 'Mia <mia@example.org>' }
		);
		expect(await view('')).toMatchObject({ state: 'ready', mine: [{ id: 'r1' }], archive: [{ id: 'egmont' }, { id: 'tanz' }, { id: 'tedeum' }, { id: 'finlandia' }] });
		expect(await view('', guest)).toEqual({ state: 'sign-in' });
	});

	it('starts from the piece and part it was opened with', async () => {
		expect(await view('?stueck=egmont&instrument=Horn&nummer=2')).toMatchObject({ piece: { id: 'egmont', hasMusic: true, present: ['Bratsche', 'Klarinette I & II in B'] }, instrument: 'Horn', number: 2 });
		const { instruments } = (await view('?stueck=egmont')) as { instruments: string[] };
		// The score can be wished for like a part; each is offered once, as the list on the page needs.
		expect(instruments.filter((name) => name === 'Partitur')).toHaveLength(1);
		expect(await view('?stueck=weg&titel=Bolero')).toMatchObject({ piece: undefined, title: 'Bolero' });
	});

	it('offers the numbered voices of a flexible arrangement', async () => {
		expect(await view('?stueck=tedeum&instrument=Stimme&nummer=5&stimmung=Es')).toMatchObject({ instrument: 'Stimme', number: 5, voiceKey: 'Es', flex: { numbers: [1, 2, 3, 4, 5] } });
		expect(await view('?stueck=egmont&instrument=Stimme&nummer=5&stimmung=Es')).toMatchObject({ instrument: '', number: null, voiceKey: '', flex: null });
	});

	const gaps = async () => ((await view('')) as { gaps: { title: string; part: string; href: string }[] }).gaps;

	it('shows members the gaps in their own part to upload, what is played next first', async () => {
		expect(await gaps()).toMatchObject([
			{ title: 'Finlandia', part: 'Kontrabass', href: '/scan-wunsch?stueck=finlandia&instrument=Kontrabass' },
			{ title: 'Egmont', part: 'Kontrabass' }
		]);
		plays = 'Flöte I';
		expect(await gaps()).toEqual([]);
		plays = 'Flöte II';
		expect(await gaps()).toMatchObject([{ title: 'Finlandia', part: 'Flöte II', href: '/scan-wunsch?stueck=finlandia&instrument=Fl%C3%B6te&nummer=2' }]);
	});

	it('counts a part someone wished for as a gap, but not one that is there or already uploaded', async () => {
		plays = 'Horn, Klarinette';
		const wish = { pieceId: 'egmont', pieceName: 'Egmont', kind: 'missing', status: 'scan', note: '', reportedBy: 'ben@example.org', reportedAt: '2026-12-20' };
		reports.push({ ...wish, id: 'r1', part: 'Horn II', row: 2 }, { ...wish, id: 'r2', part: 'Klarinette I', row: 3 }, { ...wish, id: 'r3', part: 'Horn I', status: 'done', row: 4 });
		expect(await gaps()).toMatchObject([{ part: 'Horn II' }]);
		waiting.push({ pieceId: 'egmont', part: 'Horn II' });
		expect(await gaps()).toEqual([]);
	});

	it('offers uploading only where a file can go into the archive', async () => {
		expect(await view('?stueck=egmont')).toMatchObject({ piece: { takesUpload: true } });
		expect(await view('?stueck=tanz')).toMatchObject({ piece: { takesUpload: false } });
		uploads = false;
		expect(await view('?stueck=egmont')).toMatchObject({ piece: { takesUpload: false }, gaps: [], offers: [] });
	});
});
