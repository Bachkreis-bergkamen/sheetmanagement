import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** Saving a new piece on /stuecke/neu. */

const sheet = fakeSheet();
const createPieceFolder = vi.fn();
vi.mock('./sheet-writes.ts', () => sheet.module);
vi.mock('./piece-folder.ts', () => ({ createPieceFolder }));
vi.mock('./library.ts', () => ({
	getLibrary: async () => ({ pieces: sheet.tabs.pieces!.map((row) => ({ id: `s-${row.title}`, title: row.title, sheet: row })) })
}));

const { addPiece } = await import('./archive.ts');
const as = (...rights: string[]) => ({ auth: 'on', access: { member: true, user: { email: 'mia@example.org' }, rights: new Set(rights) } }) as unknown as App.Locals;
const librarian = as('archiv.bearbeiten');

beforeEach(() => {
	createPieceFolder.mockReset();
	sheet.tabs.pieces = [{ title: 'Air' }];
	sheet.missing.pieces = [];
});

describe('a new piece', () => {
	const finlandia = { title: ' Finlandia ', subtitle: 'Tondichtung', composer: 'Jean Sibelius', genre: 'Romantik ,Klassik', duration: '8 Min.' };

	it('is saved with all its details at once, tidied like an edit', async () => {
		await expect(addPiece(librarian, formData(finlandia))).rejects.toMatchObject({ status: 303, location: '/stuecke/s-Finlandia' });
		expect(sheet.tabs.pieces![1]).toMatchObject({ title: 'Finlandia', subtitle: 'Tondichtung', composer: 'Jean Sibelius', genre: 'Romantik, Klassik', duration: '8:00' });
		expect(createPieceFolder).not.toHaveBeenCalled();
	});

	it('gets its folder on the way to the uploads, and is there also when Drive refuses', async () => {
		createPieceFolder.mockResolvedValue('folder');
		await expect(addPiece(librarian, formData({ ...finlandia, withFolder: '1' }))).rejects.toMatchObject({ location: '/stuecke/folder/noten?ordner' });
		createPieceFolder.mockRejectedValue(new Error('Drive'));
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(addPiece(librarian, formData({ title: 'Karelia', withFolder: '1' }))).rejects.toMatchObject({ location: '/stuecke/s-Karelia' });
	});

	it('is refused with what was typed when the title is taken or the duration unreadable', async () => {
		expect(await addPiece(librarian, formData({ title: 'air', composer: 'Bach' }))).toMatchObject({
			status: 400,
			data: { archiveError: t.archive.problems['title-taken'], values: { title: 'air', composer: 'Bach' } }
		});
		expect(await addPiece(librarian, formData({ title: 'Neu', duration: 'lang' }))).toMatchObject({ data: { archiveError: t.pieceEditor.problems['bad-duration'] } });
		expect(sheet.tabs.pieces).toHaveLength(1);
	});

	it('is only for those who may enter pieces', async () => {
		await expect(addPiece(as('stuecke.bearbeiten'), formData(finlandia))).rejects.toMatchObject({ status: 403 });
	});
});
