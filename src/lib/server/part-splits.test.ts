import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import { buildCatalog } from '#lib/music/catalog.ts';
import { memoryStore } from './db/memory.ts';
import { MemoryPhotoFiles } from './album-store.ts';

/** Piles of percussion: what the browser prepares, an assistant proposes, and an organiser finishes. */

let store = memoryStore();
let files = new MemoryPhotoFiles();
let folder: { folderId: string; name: string; files: { id: string; name: string; mimeType: string; modifiedTime: string }[] };
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./album.ts', () => ({ photoFiles: () => files }));
vi.mock('./env.ts', async (original) => ({ ...(await original<object>()), isDemo: () => false, appEnv: () => ({}) }));
vi.mock('./services.ts', () => ({ driveWriteEnabled: () => true }));
vi.mock('./archive-index.ts', () => ({ getArchiveIndex: async () => ({ value: { pieces: [folder] } }) }));
vi.mock('./library.ts', () => ({
	getLibrary: async () => {
		const [detail] = buildCatalog({ version: 3, archiveFolderId: '', builtAt: '', requestCount: 0, pieces: [folder], programs: [], categoryFiles: [] }, config).pieces;
		const piece = { id: detail.id, title: detail.title, detail };
		return { pieces: [piece], piecesById: new Map([[piece.id, piece]]) };
	}
}));

const { finishSplit, nextSheets, proposeSplits, savePrepared, sheetOf, splitsPage } = await import('./part-splits.ts');

const pdf = (id: string, part: string) => ({ id, name: `Carmen - ${part}.pdf`, mimeType: 'application/pdf', modifiedTime: 'v1' });
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const prepare = (fileId: string, pages = 7, modified = 'v1') => savePrepared({ fileId, modified, pages, image: pages === 1 ? null : jpeg });

beforeEach(() => {
	store = memoryStore();
	files = new MemoryPhotoFiles();
	folder = { folderId: 'carmen', name: 'Carmen', files: [pdf('pile', 'Percussion'), pdf('two', 'Percussion II'), pdf('timp', 'Pauke'), pdf('viola', 'Viola'), pdf('score', 'Partitur')] };
});

describe('files that may hold several parts', () => {
	it('are percussion without a number, and not known to have a single page', async () => {
		expect((await splitsPage()).toPrepare.map(({ id }) => id).sort()).toEqual(['pile', 'timp']);
		await store.savePartCheck({ fileId: 'timp', modified: 'v1', pages: 1, skipped: false });
		expect((await splitsPage()).toPrepare.map(({ id }) => id)).toEqual(['pile']);
	});

	it('are settled by the browser when they turn out to have one page', async () => {
		expect(await prepare('timp', 1)).toBeNull();
		expect((await splitsPage()).toPrepare.map(({ id }) => id)).toEqual(['pile']);
	});

	it('are prepared again after a change in Drive, and only as pictures', async () => {
		expect(await prepare('pile')).toBeNull();
		expect(await splitsPage()).toMatchObject({ waiting: 1 });
		folder.files[0].modifiedTime = 'v2';
		expect(await splitsPage()).toMatchObject({ waiting: 0 });
		expect(await prepare('pile')).toBe('gone');
		expect(await prepare('viola')).toBe('gone');
		expect(await savePrepared({ fileId: 'pile', modified: 'v2', pages: 7, image: new Uint8Array([1, 2]) })).toBe('bad');
		expect(await prepare('pile', 31, 'v2')).toBe('bad');
	});
});

describe('an assistant’s proposals', () => {
	it('start from the sheets of the files without one', async () => {
		await prepare('pile');
		const next = await nextSheets();
		expect(next).toMatchObject({ left: 0, notPrepared: 1, files: [{ about: { file: 'pile', piece: 'Carmen', name: 'Percussion', pages: 7, alsoThere: expect.arrayContaining(['Percussion II', 'Pauke']) }, sheet: { type: 'image/jpeg' } }] });
		expect(next.files[0].sheet!.bytes).toEqual(jpeg);
	});

	it('are shown with the names the files get and the parts there already', async () => {
		await prepare('pile');
		const parts = [{ part: 'Percussion 1', pages: '1, 3, 2' }, { part: 'Percussion 2', pages: '4-5' }, { part: 'Mallet Percussion', pages: '6' }];
		expect(await proposeSplits([{ file: 'pile', parts, leaveOut: '7', unsure: true, note: 'Seite 7 ist leer.' }])).toEqual({ proposed: 1, alreadyInArchive: [{ file: 'pile', parts: ['Percussion 2'] }] });
		expect((await nextSheets()).files).toEqual([]);
		expect((await splitsPage()).proposals).toMatchObject([
			{ id: 'pile', pages: 7, leaveOut: '7', unsure: true, parts: [{ name: 'Carmen - Percussion I.pdf' }, { name: 'Carmen - Percussion II.pdf', exists: { id: 'two' } }, { name: 'Carmen - Mallet Percussion.pdf' }] }
		]);
	});

	it('may name every usual percussion part', async () => {
		await prepare('pile');
		const usual = ['Mallet Percussion', 'Drumset', 'Glockenspiel 1', 'Xylophon', 'Snare Drum', 'Bass Drum', 'Pauke & Side Drum'];
		await proposeSplits([{ file: 'pile', parts: usual.map((part, i) => ({ part, pages: String(i + 1) })) }]);
		expect((await splitsPage()).proposals[0].parts.map(({ name }) => name)).toEqual(
			['Mallet Percussion', 'Drumset', 'Glockenspiel I', 'Xylophon', 'Snare Drum', 'Bass Drum', 'Pauke & Snare Drum'].map((part) => `Carmen - ${part}.pdf`)
		);
	});

	it('are refused with the reason, and change nothing then', async () => {
		await prepare('pile');
		const reasons = async (entry: object) => (await proposeSplits([{ file: 'pile', ...entry }])).skipped?.[0].reason;
		expect(await reasons({ file: 'viola', keep: true })).toContain('split_sheets');
		expect(await reasons({ parts: [{ part: 'Percussion 1', pages: '1-3' }] })).toContain('page 4-7');
		expect(await reasons({ parts: [{ part: 'Quatsch', pages: '1-7' }] })).toContain('no instrument for "Quatsch"');
		expect(await reasons({ parts: [{ part: 'Percussion 1', pages: '1-3' }, { part: 'Percussion I', pages: '4-7' }] })).toContain('same file name');
		expect(await reasons({ keep: true, parts: [{ part: 'Percussion 1', pages: '1-7' }] })).toContain('not both');
		expect(await splitsPage()).toMatchObject({ waiting: 1, proposals: [] });
	});

	it('can say a file is one part: it isn’t asked about again', async () => {
		await prepare('timp', 2);
		expect(await proposeSplits([{ file: 'timp', keep: true }])).toEqual({ proposed: 0, kept: 1 });
		expect(await sheetOf('timp')).toBeNull();
		expect((await splitsPage()).toPrepare.map(({ id }) => id)).toEqual(['pile']);
	});

	it('name percussion as parts print it', async () => {
		await prepare('pile');
		const names = ['Pauke', 'Drumset', 'Glockenspiel', 'Klatschen', 'Tamburin', 'Mallet Percussion 1', 'Percussion 3'];
		expect(await proposeSplits([{ file: 'pile', parts: names.map((part, i) => ({ part, pages: String(i + 1) })) }])).toMatchObject({ proposed: 1 });
	});
});

describe('a file that was cut', () => {
	it('is done, and so are its new parts, however many pages they have', async () => {
		await prepare('pile');
		expect(await finishSplit('carmen', 'pile', ['Percussion 1', 'Mallet Percussion'])).toBe(true);
		folder.files = [pdf('new1', 'Percussion I'), pdf('new2', 'Mallet Percussion')];
		expect(await splitsPage()).toEqual({ toPrepare: [], waiting: 0, proposals: [] });
		expect(await sheetOf('pile')).toBeNull();
	});

	it('isn’t asked about again when Drive let nobody take it away', async () => {
		await prepare('pile');
		await finishSplit('carmen', 'pile', ['Percussion 1'], true);
		expect((await splitsPage()).toPrepare.map(({ id }) => id)).toEqual(['timp']);
	});
});
