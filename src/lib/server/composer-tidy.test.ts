import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { memoryStore } from '#lib/server/db/memory.ts';
import { formData } from '#lib/testing/form.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/** Saving and undoing on /stuecke/komponisten (#638). */

const sheet = fakeSheet();
let store = memoryStore();
vi.mock('./sheet-writes.ts', () => sheet.module);
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./library.ts', () => ({
	getLibrary: async () => {
		const pieces = sheet.tabs.pieces!.map((row) => ({ id: row.driveFolderId || row.title, title: row.title, sheet: row }));
		return { pieces, piecesById: new Map(pieces.map((piece) => [piece.id, piece])), concerts: [] };
	}
}));

const { confirmSpellings, fillCells, renameComposers, tidyPage, undoStep } = await import('./composer-tidy.ts');
const lastStep = async () => formData({ schritt: (await tidyPage()).steps[0]?.id ?? '' });

beforeEach(() => {
	store = memoryStore();
	sheet.tabs.pieces = [
		{ title: 'Air', composer: 'Bach', genre: 'Barock', driveFolderId: 'f1' },
		{ title: 'Choral', composer: 'Bach, Mendelssohn' },
		{ title: 'Medley', contents: 'Air – Bach' },
		{ title: 'Sparkasse' }
	];
	sheet.tabs.program = [
		{ concert: 'K', position: '1', piece: 'Air' },
		{ concert: 'K', position: '2', piece: 'Motette', composer: 'Bach' }
	];
});

describe('one spelling', () => {
	const bach = () => formData({ von: 'Bach', nach: 'Johann Sebastian Bach' });

	it('goes to pieces, medleys and guests’ pieces in one step, and back', async () => {
		const before = structuredClone(sheet.tabs);
		expect(await renameComposers(bach())).toEqual({ renamed: 4 });
		expect(sheet.tabs.pieces!.map((row) => row.composer || row.contents)).toEqual(['Johann Sebastian Bach', 'Johann Sebastian Bach, Mendelssohn', 'Air – Johann Sebastian Bach', undefined]);
		expect(sheet.tabs.program![1].composer).toBe('Johann Sebastian Bach');
		expect(await undoStep(await lastStep())).toEqual({ undone: true, left: 0 });
		expect(sheet.tabs).toEqual(before);
		expect((await tidyPage()).steps).toEqual([]);
	});

	it('leaves what was edited since when undoing', async () => {
		await renameComposers(bach());
		sheet.tabs.pieces![0].composer = 'C. P. E. Bach';
		expect(await undoStep(await lastStep())).toEqual({ undone: true, left: 1 });
		expect(sheet.tabs.pieces![0].composer).toBe('C. P. E. Bach');
	});

	it('refuses two names in one, nothing chosen, and spellings that are gone', async () => {
		expect(await renameComposers(formData({ von: 'Bach', nach: 'Bach, Haydn' }))).toMatchObject({ data: { message: t.composerTidy.oneName } });
		expect(await renameComposers(formData({}))).toMatchObject({ data: { message: t.composerTidy.choose } });
		expect(await renameComposers(formData({ von: 'Grieg', nach: 'Edvard Grieg' }))).toMatchObject({ data: { message: t.composerTidy.changed } });
	});

	it('remembers what is right as it is, until that is undone', async () => {
		const names = async () => (await tidyPage()).groups.map((group) => group.to);
		expect(await names()).toEqual(['Johann Sebastian Bach', 'Felix Mendelssohn Bartholdy']);
		await confirmSpellings(formData({ von: 'Bach' }));
		expect(await names()).toEqual(['Felix Mendelssohn Bartholdy']);
		await undoStep(await lastStep());
		expect(await names()).toHaveLength(2);
	});
});

describe('missing details', () => {
	it('fills only empty cells, and empties them again', async () => {
		const data = formData({ id: ['f1', 'Sparkasse', 'Sparkasse'], feld: ['genre', 'genre', 'composer'], wert: ['Pop', 'Pop', 'Jemand'] });
		expect(await fillCells(data)).toEqual({ filled: 2, step: expect.any(String) });
		expect(sheet.tabs.pieces![0].genre).toBe('Barock');
		expect(sheet.tabs.pieces![3]).toMatchObject({ genre: 'Pop', composer: 'Jemand' });
		await undoStep(await lastStep());
		expect(sheet.tabs.pieces![3]).toMatchObject({ genre: '', composer: '' });
	});

	it('writes a catalogue number and a duration the archive’s way, and refuses what is no duration', async () => {
		const one = (feld: string, wert: string) => fillCells(formData({ id: 'f1', feld, wert }));
		expect(await one('duration', '7 Min.')).toMatchObject({ filled: 1 });
		expect(await one('catalogue', 'BWV 1068')).toMatchObject({ filled: 1 });
		expect(sheet.tabs.pieces![0]).toMatchObject({ duration: '7:00', catalogue: 'BWV 1068' });
		expect(await one('duration', 'lang')).toMatchObject({ status: 400 });
		expect(await one('recording', 'https://youtu.be/aqz-KE-bpKQ?si=x 3:45')).toMatchObject({ filled: 1 });
		expect(sheet.tabs.pieces![0].recording).toBe('https://www.youtube.com/watch?v=aqz-KE-bpKQ 3:45');
		expect(await one('recording', 'javascript:alert(1)')).toMatchObject({ status: 400 });
	});

	it('writes no other column', async () => {
		expect(await fillCells(formData({ id: 'f1', feld: 'title', wert: 'X' }))).toMatchObject({ status: 400 });
	});
});
