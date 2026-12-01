import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { partBoard } from './part-board.ts';
import { createInstrumentMatcher, parsePartName } from './part-name.ts';
import type { Part } from './types.ts';

const matcher = createInstrumentMatcher(config.instruments);
let next = 0;
function part(fileName: string): Part {
	const parsed = parsePartName(fileName, 'application/pdf', config.naming, matcher);
	return { id: `f${next++}`, fileName, label: parsed.label, kind: parsed.kind, family: parsed.family, instruments: parsed.instruments, voices: parsed.voices, notes: parsed.notes, status: parsed.status, mimeType: 'application/pdf', section: '', order: parsed.order };
}
const names = (files: { fileName: string }[]) => files.map((file) => file.fileName);

describe('partBoard', () => {
	it('gives the score and each numbered voice a row, with the files written for it', () => {
		const board = partBoard([part('Partitur.pdf'), part('Flöte 1.pdf'), part('Oboe.pdf')], 'Flöte 1 & 2; Oboe', config);
		expect(board.slots.map((slot) => slot.text)).toEqual(['Partitur', 'Flöte 1', 'Flöte 2', 'Oboe']);
		expect(names(board.slots[1].files)).toEqual(['Flöte 1.pdf']);
		expect(board.slots[2].files).toEqual([]);
		expect(board.loose).toEqual([]);
		expect(board.fromFiles).toBe(false);
	});

	it('puts a combined part on every row it covers', () => {
		const board = partBoard([part('Flöte 1 & 2.pdf')], 'Flöte 1 & 2', config);
		expect(board.slots.slice(1).map((slot) => names(slot.files))).toEqual([['Flöte 1 & 2.pdf'], ['Flöte 1 & 2.pdf']]);
	});

	it('leaves unread names and instruments the Besetzung lacks in the tray', () => {
		const board = partBoard([part('Flöte.pdf'), part('scan_0042.pdf'), part('Oboe.pdf')], 'Flöte', config);
		expect(board.loose.map((file) => [file.fileName, file.reason])).toEqual([
			['scan_0042.pdf', 'unread'],
			['Oboe.pdf', 'unlisted']
		]);
		expect(board.loose[1].voices).toBe('Oboe');
	});

	it('keeps the soloist apart from the section', () => {
		const board = partBoard([part('Solo Geige.pdf'), part('Geige 1.pdf')], 'Solo Geige; Geige 1', config);
		expect(board.slots.map((slot) => [slot.text, names(slot.files)])).toEqual([
			['Partitur', []],
			['Solo Geige', ['Solo Geige.pdf']],
			['Geige 1', ['Geige 1.pdf']]
		]);
	});

	it('takes the rows from the files without a Besetzung', () => {
		const board = partBoard([part('Horn 1.pdf'), part('Horn 2.pdf')], '', config);
		expect(board.fromFiles).toBe(true);
		expect(board.slots.map((slot) => slot.text)).toEqual(['Partitur', 'Horn 1', 'Horn 2']);
	});

	it('leaves recordings and subfolders out', () => {
		const sub = { ...part('Geige 1.pdf'), section: 'sub' };
		const board = partBoard([sub, { ...part('Aufnahme.mp3'), kind: 'audio' as const }], 'Geige 1', config);
		expect(board.slots[1].files).toEqual([]);
		expect(board.loose).toEqual([]);
	});
});
