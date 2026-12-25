import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import type { Library, LibraryPiece } from '#lib/server/library.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** A piece's page (/stuecke/[id], #483): its notes from rehearsals and its folder in Drive. */

const sheet = fakeSheet();
class FolderError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}
const drive = { create: vi.fn(), placeholder: vi.fn() };
const piece = { id: 'p1', title: 'Egmont', sheet: { title: 'Egmont-Ouvertüre' }, playedAt: ['spring'] } as unknown as LibraryPiece;
const concerts = [
	{ id: 'autumn', title: 'Herbst', dateKey: '2026-10-01', sheet: { ref: 'Herbst (2026)' } },
	{ id: 'spring', title: 'Frühjahr', dateKey: '2027-04-01', sheet: { ref: 'Frühjahr (2027)' } },
	{ id: 'summer', title: 'Sommer', dateKey: '2027-07-01', sheet: { ref: 'Sommer (2027)' } }
];
const library = {
	today: '2027-01-10',
	concerts,
	piecesById: new Map([['p1', piece]]),
	concertByName: (name: string) => concerts.find((one) => one.sheet.ref === name)
} as unknown as Library;

vi.mock('#lib/server/sheet-writes.ts', () => sheet.module);
vi.mock('#lib/server/members.ts', () => ({ today: () => '2027-01-10' }));
vi.mock('#lib/server/repertoire.ts', () => ({}));
vi.mock('#lib/server/feedback.ts', () => ({ formText: (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max) }));
vi.mock('#lib/server/auth/index.ts', async () => {
	const { error } = await import('@sveltejs/kit');
	return { requireRight: (locals: App.Locals, right: Right) => void (locals.access.rights.has(right) || error(403, 'no right')) };
});
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => library, isPastConcert: (one: { dateKey: string }, today: string) => one.dateKey < today }));
vi.mock('#lib/server/piece-folder.ts', () => ({
	FolderError,
	createPieceFolder: (...args: unknown[]) => drive.create(...args),
	addPlaceholder: (...args: unknown[]) => drive.placeholder(...args)
}));

const { addNote, deleteNote, notesFor } = await import('./notes.ts');
const { addMissingPart, createFolder } = await import('./folder.ts');

const signedIn = (...rights: Right[]) => ({ access: { user: { email: 'dora@x.org', name: 'Dora' }, member: true, rights: new Set(rights) } }) as unknown as App.Locals;
const dora = signedIn('programme.bearbeiten');
const post = (fields: FormFields) => new Request('http://app/', { method: 'POST', body: formData(fields) });

beforeEach(() => {
	delete sheet.tabs.pieceNotes;
	drive.create.mockReset();
	drive.placeholder.mockReset();
});

describe('notes from rehearsals', () => {
	it('are saved with who wrote them and when', async () => {
		expect(await addNote(dora, 'p1', post({ text: 'Takt 40: Sprung', concert: 'Frühjahr (2027)' }))).toEqual({ noteSaved: true });
		expect(sheet.tabs.pieceNotes).toMatchObject([{ piece: 'Egmont-Ouvertüre', note: 'Takt 40: Sprung', concert: 'Frühjahr (2027)', by: 'Dora', at: '2027-01-10' }]);
	});

	it('keep what was typed when something is wrong: no text, or a concert that is over', async () => {
		expect(await addNote(dora, 'p1', post({ text: ' ' }))).toMatchObject({ status: 400, data: { noteError: t.pieceNotes.problems.empty } });
		expect(await addNote(dora, 'p1', post({ text: 'Strich', concert: 'Herbst (2026)' }))).toMatchObject({ status: 400, data: { noteValues: { text: 'Strich' } } });
		expect(sheet.tabs.pieceNotes).toBeUndefined();
	});

	it('are for those who plan the programmes', async () => {
		await expect(addNote(signedIn(), 'p1', post({ text: 'x' }))).rejects.toMatchObject({ status: 403 });
		await expect(deleteNote(signedIn(), post({ id: 'n1' }))).rejects.toMatchObject({ status: 403 });
	});

	it('are deleted by id; one already gone says so', async () => {
		sheet.tabs.pieceNotes = [
			{ piece: 'Egmont-Ouvertüre', note: 'a', id: 'n1' },
			{ piece: 'Egmont-Ouvertüre', note: 'b', id: 'n2' }
		];
		expect(await deleteNote(dora, post({ id: 'n1' }))).toEqual({ noteDeleted: true });
		expect(sheet.tabs.pieceNotes.map((row) => row.id)).toEqual(['n2']);
		expect(await deleteNote(dora, post({ id: 'n1' }))).toMatchObject({ status: 409, data: { noteError: t.pieceNotes.gone } });
	});

	it('show those of past concerts apart, and offer the coming concerts, its own first', () => {
		const note = (id: string, concert: string) => ({ id, piece: 'Egmont-Ouvertüre', pieceName: 'Egmont-Ouvertüre', text: id, section: '', concert, by: '', at: '2026-09-01' });
		const notes = [note('old', 'Herbst (2026)'), note('new', 'Frühjahr (2027)'), note('always', '')] as unknown as Parameters<typeof notesFor>[2];
		const shown = notesFor(library, piece, notes, dora);
		expect(shown.current.map((one) => one.id).sort()).toEqual(['always', 'new']);
		expect(shown.earlier.map((one) => one.id)).toEqual(['old']);
		expect(shown.form?.concerts.map((one) => one.value)).toEqual(['Frühjahr (2027)', 'Sommer (2027)']);
		expect(notesFor(library, piece, notes, signedIn()).form).toBeNull();
	});
});

describe('the folder in Drive', () => {
	it('opens the new piece to upload into', async () => {
		drive.create.mockResolvedValue('neu/1');
		await expect(createFolder(dora, 'p1', post({ name: 'Egmont' }))).rejects.toMatchObject({ status: 303, location: '/stuecke/neu%2F1/noten?ordner' });
		expect(drive.create).toHaveBeenCalledExactlyOnceWith(dora, 'p1', 'Egmont');
	});

	it('says what is wrong and keeps the name; an unknown failure gets a plain message', async () => {
		drive.create.mockRejectedValueOnce(new FolderError(409, 'Gibt es schon'));
		expect(await createFolder(dora, 'p1', post({ name: 'Egmont' }))).toMatchObject({ status: 409, data: { folderError: 'Gibt es schon', folderName: 'Egmont' } });
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		drive.create.mockRejectedValueOnce(new Error('ECONNRESET'));
		expect(await createFolder(dora, 'p1', post({ name: 'Egmont' }))).toMatchObject({ status: 503, data: { folderError: t.pieceFolder.failed } });
		log.mockRestore();
	});

	it('marks a missing part, for instruments the app knows', async () => {
		drive.placeholder.mockResolvedValue('Egmont - Geige II - FEHLT');
		expect(await addMissingPart(dora, 'p1', post({ instrument: 'Geige', number: '2' }))).toEqual({ placeholderCreated: 'Egmont - Geige II - FEHLT' });
		expect(drive.placeholder).toHaveBeenCalledExactlyOnceWith(dora, 'p1', 'Geige II');
		expect(await addMissingPart(dora, 'p1', post({ instrument: 'Nasenflöte' }))).toMatchObject({ status: 400 });
	});
});
