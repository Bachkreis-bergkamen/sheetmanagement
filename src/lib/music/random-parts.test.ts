import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { parseInstruments } from './my-parts.ts';
import { randomPart } from './random-parts.ts';
import type { Part, PieceDetail } from './types.ts';

const part = (id: string, instrument: string, more: Partial<Part> = {}) =>
	({ id, label: instrument, kind: 'stimme', instruments: instrument ? [instrument] : [], voices: instrument ? [{ instrument, numbers: [] }] : [], mimeType: 'application/pdf', status: 'ok', notes: [], ...more }) as Part;
const piece = (id: string, ...parts: Part[]) => ({ id, title: id, sections: [], parts }) as unknown as PieceDetail;

/** Every part from the start on, as someone tapping "next" sees them. */
function walk(pieces: PieceDetail[], instrument: string | null, seed: number, step: 1 | -1 = 1) {
	const choices = instrument === null ? null : parseInstruments(instrument, config);
	const seen: string[] = [];
	let current: string | undefined = step === 1 ? undefined : walk(pieces, instrument, seed).at(-1);
	if (current && step === -1) seen.push(current);
	const pieceOf = (id: string) => pieces.find((each) => each.parts.some((p) => p.id === id))!.id;
	if (current) current = pieceOf(current);
	for (;;) {
		const found = randomPart(pieces, { choices, music: config, seed, current, step });
		if (!found) return seen;
		seen.push(found.id);
		current = pieceOf(found.id);
	}
}

const archive = Array.from({ length: 12 }, (_, i) => piece(`stueck-${i}`, part(`geige-${i}`, 'Geige'), part(`floete-${i}`, 'Querflöte')));

describe('randomPart', () => {
	it('goes through every piece once, in the same order for a seed, and back the same way', () => {
		const order = walk(archive, 'Geige', 7);
		expect([...order].sort()).toEqual(archive.map((each) => each.parts[0].id).sort());
		expect(walk(archive, 'Geige', 7)).toEqual(order);
		expect(walk(archive, 'Geige', 7, -1)).toEqual([...order].reverse());
		expect(walk(archive, 'Geige', 8)).not.toEqual(order);
	});

	it('keeps the order when a piece is added to the archive', () => {
		const more = [piece('neu', part('geige-neu', 'Geige')), ...archive];
		expect(walk(more, 'Geige', 7).filter((id) => id !== 'geige-neu')).toEqual(walk(archive, 'Geige', 7));
	});

	it("only draws the member's own parts, skipping pieces without one", () => {
		const mixed = [piece('a', part('horn', 'Horn')), piece('b', part('geige', 'Geige')), piece('c')];
		expect(walk(mixed, 'Geige', 3)).toEqual(['geige']);
		expect(walk(mixed, null, 3).sort()).toEqual(['geige', 'horn']);
	});

	it('leaves out scores, recordings, missing parts and files that are no PDF', () => {
		const nothing = piece(
			'a',
			part('partitur', 'Partitur', { kind: 'partitur' }),
			part('audio', 'Geige', { kind: 'audio', mimeType: 'audio/mpeg' }),
			part('fehlt', 'Geige', { status: 'missing' }),
			part('word', 'Geige', { mimeType: 'application/msword' }),
			part('namenlos', '')
		);
		expect(walk([nothing], null, 1)).toEqual([]);
	});

	it('starts over from the first when the part shown is of no known piece', () => {
		const first = walk(archive, null, 5)[0];
		expect(randomPart(archive, { choices: null, music: config, seed: 5, current: 'weg' })?.id).toBe(first);
	});
});
