import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '#lib/server/db/memory.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** An assistant filling the pieces' gaps: what it is shown, and what is saved. */

const sheet = fakeSheet();
let store = memoryStore();
let spent = false;
class YoutubeSpentError extends Error {}
vi.mock('../sheet-writes.ts', () => sheet.module);
vi.mock('../db/index.ts', () => ({ getStore: () => store }));
vi.mock('../youtube.ts', () => ({
	YoutubeSpentError,
	youtubeEnabled: () => true,
	videoSeconds: async (id: string) => (id === 'aaaaaaaaaaa' ? 225 : undefined),
	findRecordings: async ({ title }: { title: string }) => {
		if (spent) throw new YoutubeSpentError();
		return [{ id: 'aaaaaaaaaaa', title, channel: 'Orchester', seconds: 225, fits: true, lengthFits: false }];
	}
}));
vi.mock('../library.ts', () => ({
	getLibrary: async () => {
		const pieces = sheet.tabs.pieces!.map((row) => ({ id: row.driveFolderId || `s-${row.title}`, title: row.title, composer: row.composer || undefined, catalogue: row.catalogue || undefined, sheet: row }));
		return { pieces, piecesById: new Map(pieces.map((piece) => [piece.id, piece])), concerts: [] };
	}
}));

const { fillGaps, listGaps, searchRecordings, USUAL_GAPS } = await import('./piece-gaps.ts');
const all = { fields: USUAL_GAPS, limit: 50, offset: 0 };

beforeEach(() => {
	store = memoryStore();
	spent = false;
	sheet.tabs.pieces = [
		{ title: 'Air', composer: 'Bach', genre: 'Barock', catalogue: 'BWV 1068', duration: '5:00', recording: 'https://youtu.be/aaaaaaaaaaa', driveFolderId: 'f1' },
		{ title: 'Pavane', composer: 'Gabriel Fauré', genre: 'Romantik', duration: '6:00' },
		{ title: 'Disney Medley', genre: 'Filmmusik', composer: 'Alan Menken' },
		{ title: 'Choral', driveFolderId: 'f2' },
		{ title: 'Choral', composer: 'Bach', driveFolderId: 'f3' }
	];
});

describe('the gaps', () => {
	it('are listed by title with what is known; an id only where the title isn’t enough', async () => {
		const found = await listGaps(all);
		expect(found.open).toBe(4);
		expect(found.genres).toContain('Romantik');
		expect(found.pieces[0]).toEqual({ title: 'Pavane', composer: 'Gabriel Fauré', missing: 'catalogue,recording' });
		expect(found.pieces[2]).toMatchObject({ title: 'Choral', id: 'f2' });
	});

	it('come in pages, the genres only with the first', async () => {
		expect(await listGaps({ ...all, limit: 1 })).toMatchObject({ nextOffset: 1 });
		const last = await listGaps({ ...all, offset: 3 });
		expect(last).not.toHaveProperty('nextOffset');
		expect(last).not.toHaveProperty('genres');
	});

	it('ask for songs only in a medley', async () => {
		expect((await listGaps({ ...all, fields: ['contents'] })).pieces.map((piece) => piece.title)).toEqual(['Disney Medley']);
	});
});

describe('recordings', () => {
	it('are found by title, and say when the day’s searches are gone', async () => {
		expect(await searchRecordings(['pavane', 'Nichts'])).toEqual({
			results: [
				{ piece: 'pavane', found: [{ video: 'aaaaaaaaaaa', title: 'Pavane', channel: 'Orchester', length: '3:45', fits: true, otherArrangement: true }] },
				{ piece: 'Nichts', problem: 'no such piece' }
			]
		});
		spent = true;
		expect(await searchRecordings(['Pavane'])).toMatchObject({ spentForToday: true, results: [{ problem: 'no searches left today' }] });
	});
});

describe('filling', () => {
	it('writes many cells in one step, in the archive’s spelling, with the video’s length', async () => {
		const result = await fillGaps([
			{ piece: 'Pavane', catalogue: 'Op. 50', recording: 'aaaaaaaaaaa' },
			{ piece: 'f2', composer: 'Mendelssohn', genre: 'romantik' }
		]);
		expect(result).toEqual({ filled: 4, undo: expect.any(String) });
		expect(sheet.tabs.pieces![1]).toMatchObject({ catalogue: 'Op. 50', recording: 'https://www.youtube.com/watch?v=aaaaaaaaaaa 3:45' });
		expect(sheet.tabs.pieces![3]).toMatchObject({ composer: 'Felix Mendelssohn Bartholdy', genre: 'Romantik' });
	});

	it('leaves what is there, and says why something was skipped', async () => {
		const before = structuredClone(sheet.tabs.pieces);
		expect(await fillGaps([{ piece: 'Choral', genre: 'Barock' }, { piece: 'Pavane', genre: 'Impressionismus', recording: 'bbbbbbbbbbb', duration: 'lang' }])).toEqual({
			filled: 0,
			skipped: [
				{ piece: 'Choral', reason: expect.stringContaining('f2, f3') },
				{ piece: 'Pavane', field: 'genre', reason: expect.stringContaining('genres') },
				{ piece: 'Pavane', field: 'duration', reason: expect.stringContaining('7:30') },
				{ piece: 'Pavane', field: 'recording', reason: expect.stringContaining('no video') }
			]
		});
		expect(sheet.tabs.pieces).toEqual(before);
		expect(await fillGaps([{ piece: 'Pavane', composer: 'Jemand', catalogue: 'Op. 50' }])).toMatchObject({ filled: 1, skipped: [{ piece: 'Pavane', field: 'composer', reason: 'already filled' }] });
		expect(sheet.tabs.pieces![1].composer).toBe('Gabriel Fauré');
	});
});
