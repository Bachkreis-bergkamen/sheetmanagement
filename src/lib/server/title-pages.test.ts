import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import { buildCatalog } from '#lib/music/catalog.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';
import { MemoryPhotoFiles } from './album-store.ts';
import { memoryStore } from './db/memory.ts';

/** Title pages: what the browser prepares, what an assistant reads and fills, and its remarks. */

const sheet = fakeSheet();
let store = memoryStore();
let files = new MemoryPhotoFiles();
let folders: { folderId: string; name: string; files: { id: string; name: string; mimeType: string; modifiedTime: string }[] }[] = [];
vi.mock('./sheet-writes.ts', () => sheet.module);
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./album.ts', () => ({ photoFiles: () => files }));
vi.mock('./env.ts', async (original) => ({ ...(await original<object>()), isDemo: () => false, appEnv: () => ({}) }));
vi.mock('./youtube.ts', () => ({ YoutubeSpentError: class extends Error {}, youtubeEnabled: () => false }));
vi.mock('./archive-index.ts', () => ({ getArchiveIndex: async () => ({ value: { pieces: folders } }) }));
vi.mock('./library.ts', () => ({
	getLibrary: async () => {
		const details = buildCatalog({ version: 3, archiveFolderId: '', builtAt: '', requestCount: 0, pieces: folders, programs: [], categoryFiles: [] }, config).pieces;
		const pieces = sheet.tabs.pieces!.map((row) => ({ id: row.driveFolderId || `s-${row.title}`, title: row.title, composer: row.composer || undefined, sheet: row, detail: details.find(({ id }) => id === row.driveFolderId) }));
		return { pieces, piecesById: new Map(pieces.map((piece) => [piece.id, piece])), concerts: [] };
	}
}));

const { nextTitlePages, remarkDone, saveTitlePages, saveTitlePicture, titlePagesPage, titlePicture } = await import('./title-pages.ts');

const folder = (folderId: string, name: string, parts: string[]) => ({ folderId, name, files: parts.map((part) => ({ id: `${folderId}-${part}`, name: `${name} - ${part}.pdf`, mimeType: 'application/pdf', modifiedTime: 'v1' })) });
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const prepareAll = async () => {
	for (const { id, version } of (await titlePagesPage()).toPrepare) expect(await saveTitlePicture(id, version, jpeg)).toBeNull();
};
const row = (title: string) => sheet.tabs.pieces!.find((each) => each.title === title)!;

beforeEach(() => {
	store = memoryStore();
	files = new MemoryPhotoFiles();
	folders = [folder('carmen', 'Carmen', ['Flöte', 'Geige I', 'Partitur']), folder('air', 'Air', ['Viola']), folder('full', 'Fertig', ['Partitur'])];
	sheet.tabs.pieces = [
		{ title: 'Carmen', composer: 'Georges Bizet', driveFolderId: 'carmen' },
		{ title: 'Air', driveFolderId: 'air' },
		{ title: 'Fertig', composer: 'Bach', arranger: 'Isaac', driveFolderId: 'full' },
		{ title: 'Ohne Noten' }
	];
});

describe('title pages', () => {
	it('are drawn for pieces with a gap and with files: a violin part if there is one, and the score', async () => {
		expect((await titlePagesPage()).toPrepare).toMatchObject([
			{ id: 'carmen', part: 'carmen-Geige I', score: 'carmen-Partitur' },
			{ id: 'air', part: 'air-Viola', score: undefined }
		]);
	});

	it('are taken only as pictures of the files as they are, and drawn again after a change', async () => {
		const [{ id, version }] = (await titlePagesPage()).toPrepare;
		expect(await saveTitlePicture(id, version, new Uint8Array([1, 2]))).toBe('bad');
		expect(await saveTitlePicture('full', version, jpeg)).toBe('gone');
		await prepareAll();
		expect(await titlePagesPage()).toMatchObject({ toPrepare: [], waiting: 2 });
		folders[0].files[1].modifiedTime = 'v2';
		expect(await titlePagesPage()).toMatchObject({ toPrepare: [{ id: 'carmen' }], waiting: 1 });
		expect(await saveTitlePicture(id, version, jpeg)).toBe('gone');
	});

	it('come with what is known and what is missing', async () => {
		await prepareAll();
		const next = await nextTitlePages();
		expect(next).toMatchObject({ left: 0, notPrepared: 0, pieces: [{ about: { title: 'Carmen', composer: 'Georges Bizet', missing: 'arranger' } }, { about: { title: 'Air', missing: 'composer,arranger' } }] });
		expect(next.pieces[0].picture).toEqual({ bytes: jpeg, type: 'image/jpeg' });
	});

	it('fill only what is empty, and no piece is asked about twice', async () => {
		await prepareAll();
		expect(await saveTitlePages([{ piece: 'Carmen', composer: 'Falsch', arranger: 'Jack Bullock' }, { piece: 'Air' }])).toMatchObject({ read: 2, filled: 1 });
		expect(row('Carmen')).toMatchObject({ composer: 'Georges Bizet', arranger: 'Jack Bullock' });
		expect(await titlePagesPage()).toEqual({ toPrepare: [], waiting: 0, remarks: [] });
		expect(await titlePicture('air')).toBeNull();
	});

	it('leave a remark with the picture until someone looked', async () => {
		await prepareAll();
		await saveTitlePages([{ piece: 'Carmen', remark: 'Gedruckt steht Rodion Schtschedrin.' }]);
		expect((await titlePagesPage()).remarks).toEqual([{ id: 'carmen', title: 'Carmen', remark: 'Gedruckt steht Rodion Schtschedrin.' }]);
		expect(await titlePicture('carmen')).not.toBeNull();
		await remarkDone('carmen');
		expect((await titlePagesPage()).remarks).toEqual([]);
		expect(await titlePicture('carmen')).toBeNull();
	});

	it('stay open where a value was refused or the piece doesn’t wait', async () => {
		await prepareAll();
		const result = await saveTitlePages([{ piece: 'Air', arranger: 'x'.repeat(400) }, { piece: 'Fertig', arranger: 'Y' }]);
		expect(result).toMatchObject({ read: 0, filled: 0, skipped: [{ piece: 'Fertig', reason: expect.stringContaining('title_pages') }, { piece: 'Air', field: 'arranger', reason: 'too long' }] });
		expect(await titlePagesPage()).toMatchObject({ waiting: 2 });
	});
});
