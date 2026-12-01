import { describe, expect, it } from 'vitest';
import type { PieceDetail } from '#lib/music/types.ts';
import { partOfName, slotName } from './naming.ts';

/** A piece folder with these files directly in it; only what the names need. */
function piece(title: string, files: string[]): PieceDetail {
	return {
		id: 'folder',
		title,
		folderName: title,
		parts: files.map((fileName, i) => ({ id: `f${i}`, fileName, mimeType: 'application/pdf', section: '' })),
		sections: []
	} as unknown as PieceDetail;
}

describe('slotName', () => {
	const fame = piece('Fame', ['Fame - Flöte I.pdf', 'Fame - Oboe.pdf']);

	it('names a row of the board as the convention does, with the short title the files use', () => {
		const name = slotName(fame, 'Flöte 2');
		expect(name).toMatch(/^Fame - Flöte II\.pdf$/);
		expect(partOfName(name!, 'Fame')).toBe('Flöte 2');
	});

	it('names a part for several rows', () => {
		expect(partOfName(slotName(fame, 'Flöte 1 & 2')!, 'Fame')).toBe('Flöte 1 & 2');
	});

	it('names the score with the featured prefix', () => {
		expect(slotName(fame, 'Partitur')).toMatch(/Fame - Partitur\.pdf$/);
	});

	it('names nothing for words that are no part', () => {
		expect(slotName(fame, 'Kaffeepause')).toBeUndefined();
	});
});
