import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programVersion } from '#lib/repertoire/program-edit.ts';
import * as t from '#lib/i18n/texts.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** The programme editor (/kalender/[id]/programm, #483): what saving and sharing a programme writes, and when it's refused. */

const sheet = fakeSheet();
/** One after the other, like the real lock; reads take a moment, so saves at once would interleave without it. */
let tail: Promise<unknown> = Promise.resolve();
const deleteRows = vi.fn(sheet.module.deleteRows);
vi.mock('#lib/server/sheet-writes.ts', () => ({
	...sheet.module,
	readTab: async (key: 'program' | 'concerts') => {
		const table = await sheet.module.readTab(key);
		await new Promise((done) => setTimeout(done, 1));
		return table;
	},
	deleteRows: (...args: Parameters<typeof sheet.module.deleteRows>) => deleteRows(...args),
	withSheetLock: <T>(run: () => Promise<T>) => {
		const turn = tail.then(run);
		tail = turn.catch(() => undefined);
		return turn;
	}
}));

const concert = (id: string, title: string, more: object = {}) => ({
	id,
	title,
	dateKey: '2027-04-01',
	orchestras: ['EO'],
	partners: [],
	sharedWith: [],
	program: [{ title: 'Bolero' }],
	sheet: { key: title, ref: title, title, dateText: '', program: [] },
	...more
});
const concerts = [concert('fruehling', 'Frühling'), concert('herbst', 'Herbst'), concert('leer', 'Leer', { program: [] })];
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => ({ concerts, concertsById: new Map(concerts.map((one) => [one.id, one])) }) }));
vi.mock('#lib/server/repertoire.ts', () => ({
	getRepertoire: async () => ({ ok: true, repertoire: { concertNames: new Map(concerts.map((one) => [one.title, { key: one.title }])) } }),
	getFeedback: async () => null
}));
const planWishes = vi.fn(async (_ids: string[]) => {});
vi.mock('#lib/server/feedback.ts', () => ({ planWishes: (ids: string[]) => planWishes(ids) }));
vi.mock('#lib/server/archive.ts', () => ({ pickablePieces: () => [] }));
vi.mock('#lib/server/env.ts', () => ({ isOn: () => true }));
vi.mock('#lib/server/current-program.ts', () => ({ currentProgramAvailable: () => false }));

const { saveProgram, shareProgram } = await import('./save.ts');

const post = (fields: Record<string, string>) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const version = async (title: string) => programVersion((await sheet.module.readTab('program')) as never, title);
const entries = (...pieces: string[]) => JSON.stringify(pieces.map((piece) => ({ piece, notes: '' })));
const played = (title: string) => sheet.tabs.program!.filter((row) => row.concert === title).map((row) => `${row.position} ${row.piece}`);
/** Where an action went: the redirect's address, or the refusal's status and message. */
async function outcome(work: Promise<unknown>) {
	try {
		const answer = (await work) as { status: number; data: { message: string } };
		return { status: answer.status, message: answer.data.message };
	} catch (cause) {
		if (isRedirect(cause)) return cause.location;
		throw cause;
	}
}

beforeEach(() => {
	sheet.tabs.concerts = [{ title: 'Frühling', sameProgramAs: '' }, { title: 'Herbst', sameProgramAs: '' }];
	sheet.tabs.program = [
		{ concert: 'Frühling', position: '1', piece: 'Moldau', notes: '' },
		{ concert: 'Herbst', position: '1', piece: 'Bolero', notes: '' }
	];
	deleteRows.mockClear();
	planWishes.mockClear();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('saving a programme', () => {
	it('replaces the concert’s own rows only, and marks the wishes taken in', async () => {
		const request = post({ entries: entries('Egmont', 'Moldau'), version: await version('Frühling'), wishes: 'w1, w2' });
		expect(await outcome(saveProgram('fruehling', request))).toBe('/kalender/fruehling?planung=programm&gespeichert');
		expect(played('Frühling')).toEqual(['1 Egmont', '2 Moldau']);
		expect(played('Herbst')).toEqual(['1 Bolero']);
		expect(planWishes).toHaveBeenCalledWith(['w1', 'w2']);
	});

	it('refuses the second of two people saving at once, instead of keeping both programmes', async () => {
		const seen = await version('Frühling');
		const both = await Promise.all([
			outcome(saveProgram('fruehling', post({ entries: entries('Egmont'), version: seen }))),
			outcome(saveProgram('fruehling', post({ entries: entries('Finlandia'), version: seen })))
		]);
		expect(both).toEqual(['/kalender/fruehling?planung=programm&gespeichert', { status: 409, message: t.editor.conflict }]);
		expect(played('Frühling')).toEqual(['1 Egmont']);
	});

	it('says why the database refused it, rather than to try again', async () => {
		const { error } = await import('@sveltejs/kit');
		deleteRows.mockImplementationOnce(async () => error(409, t.common.sheetChanged));
		const request = post({ entries: entries('Egmont'), version: await version('Frühling') });
		expect(await outcome(saveProgram('fruehling', request))).toEqual({ status: 409, message: t.common.sheetChanged });
	});

	it('refuses what it can’t read', async () => {
		expect(await outcome(saveProgram('fruehling', post({ entries: 'kaputt' })))).toMatchObject({ status: 400 });
		expect(await outcome(saveProgram('gibtsnicht', post({ entries: entries('Egmont') })))).toEqual({ status: 409, message: t.editor.notInSheet });
	});
});

describe('playing another concert’s programme', () => {
	it('names the other concert and drops the own rows', async () => {
		const request = post({ source: 'Herbst', version: await version('Frühling') });
		expect(await outcome(shareProgram('fruehling', request))).toBe('/kalender/fruehling?planung=programm&gespeichert');
		expect(sheet.tabs.concerts![0].sameProgramAs).toBe('Herbst');
		expect(played('Frühling')).toEqual([]);
		expect(played('Herbst')).toEqual(['1 Bolero']);
	});

	it('needs another concert that has one, and the version the editor showed', async () => {
		for (const source of ['Frühling', 'Leer', 'Unbekannt']) {
			expect(await outcome(shareProgram('fruehling', post({ source, version: '' })))).toEqual({ status: 400, message: t.editor.shareUnknown });
		}
		expect(await outcome(shareProgram('fruehling', post({ source: 'Herbst', version: 'alt' })))).toEqual({ status: 409, message: t.editor.conflict });
		expect(played('Frühling')).toEqual(['1 Moldau']);
	});
});
