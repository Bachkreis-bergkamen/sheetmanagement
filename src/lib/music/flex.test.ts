import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { flexKeys, flexRows } from './flex-rows.ts';
import { instrumentationFromParts, missingVoices, readInstrumentation, scoredFor } from './instrumentation.ts';
import { flexKeyOf, formatInstrument, matchParts, parseInstruments } from './my-parts.ts';
import { choicesAt, checkAssignment, parseAssigned } from './part-assignments.ts';
import { createInstrumentMatcher, parsePartName } from './part-name.ts';
import type { Part } from './types.ts';

const matcher = createInstrumentMatcher(config.instruments);
const part = (fileName: string): Part => ({ ...parsePartName(`${fileName}.pdf`, 'application/pdf', config.naming, matcher), id: fileName, fileName, mimeType: 'application/pdf', section: '' });

/** Named as in the archive: not every voice in every key, some with files of their own and copies. */
const teDeum = [
	...[1, 4, 5].map((n) => `Stimme ${n} in B`),
	'Stimme 1 in B Duplikat',
	'Stimme 5 in B Duplikat',
	...[1, 2, 3, 5].map((n) => `Stimme ${n} in C`),
	'Stimme 4 in C: Viola',
	'Stimme 3 in Es',
	'Stimme 3 in Es Duplikat',
	'Stimme 4 in Es',
	'Stimme 4 in Es Duplikat',
	'Stimme 3 in F',
	'Stimme 4 in F',
	'Tenor-Saxophon IV'
].map(part);
const gavotte = [...[3, 4, 5].map((n) => `Stimme ${n} in B`), ...[1, 2, 3, 5].map((n) => `Stimme ${n} in C`), 'Stimme 3 in Es', 'Stimme 4 in Es', 'Stimme 3 in F', 'Stimme 4 in F', 'Tenor-Saxophon', 'Viola'].map(part);
const thriller = ['Stimme 1: Geige', 'Stimme 2: Geige', 'Stimme 3: Geige', 'Stimme 3 in B: Klarinette & Trompete', 'Stimme 4: Posaune & Fagott', 'Stimme 5: Posaune & Fagott'].map(part);

const own = (parts: Part[], instrument: string) => matchParts(parts, parseInstruments(instrument, config)[0], config).own.map((each) => each.fileName);

describe('numbered voices of a flexible arrangement', () => {
	it('reads the voice and its key from the file name', () => {
		expect(part('Stimme 3 in Es').flex).toEqual({ numbers: [3], key: 'Es' });
		expect(part('Stimme 4 & 5').flex).toEqual({ numbers: [4, 5] });
		expect(part('Geige II').flex).toBeUndefined();
	});

	it.each([
		['Flöte', 'Stimme 1 in C'],
		['Geige I', 'Stimme 1 in C'],
		['Geige II', 'Stimme 2 in C'],
		['Geige III', 'Stimme 3 in C'],
		['Violoncello', 'Stimme 5 in C'],
		['Kontrabass', 'Stimme 5 in C'],
		['Tuba', 'Stimme 5 in C'],
		['Klarinette I', 'Stimme 1 in B'],
		// No voice 2 or 3 in B: the first instead.
		['Trompete II', 'Stimme 1 in B'],
		['Bassklarinette', 'Stimme 5 in B'],
		['Alt-Saxophon', 'Stimme 3 in Es'],
		['Bariton-Saxophon', 'Stimme 4 in Es'],
		['Horn', 'Stimme 3 in F'],
		// Files that name the instrument come first.
		['Viola', 'Stimme 4 in C: Viola'],
		['Tenor-Saxophon', 'Tenor-Saxophon IV']
	])('Te Deum: %s plays from %s', (instrument, file) => expect(own(teDeum, instrument)).toEqual([file]));

	it('finds a part for everyone in the table', () => {
		for (const player of Object.keys(config.flexVoices!)) for (const piece of [teDeum, gavotte]) expect(own(piece, player), player).toHaveLength(1);
	});

	it('gives nobody a part whom the table leaves out', () => expect(own(teDeum, 'Pauke')).toEqual([]));

	it('takes one voice where several name the instrument', () => {
		expect(own(thriller, 'Geige I')).toEqual(['Stimme 1: Geige']);
		expect(own(thriller, 'Geige II')).toEqual(['Stimme 2: Geige']);
		expect(own(thriller, 'Posaune')).toEqual(['Stimme 4: Posaune & Fagott']);
		expect(own(thriller, 'Trompete I')).toEqual(['Stimme 3 in B: Klarinette & Trompete']);
	});

	it('prefers a voice that is there to a placeholder', () => expect(own([part('Stimme 1 in C - FEHLT'), part('Stimme 2 in C')], 'Flöte')).toEqual(['Stimme 2 in C']));
});

describe('an assigned voice', () => {
	const members = { email: 'a@example.org', choices: parseInstruments('Klarinette I', config) };
	const assignment = { who: 'a@example.org', part: 'Stimme 4', pieceName: 'Te Deum', concert: '' };

	it('is accepted and found in the key the member reads', () => {
		expect(parseAssigned('Stimme 4', config)).toEqual([{ instrument: 'Stimme', numbers: [4] }]);
		expect(checkAssignment(assignment, { who: ['a@example.org'], concerts: [] }, config)).not.toHaveProperty('problem');
		const [choice] = choicesAt(members, [assignment] as never, { piece: 'Te Deum', concerts: [] } as never, config);
		expect(formatInstrument(choice)).toBe('Stimme 4');
		expect(matchParts(teDeum, choice, config).own.map((each) => each.fileName)).toEqual(['Stimme 4 in B']);
	});

	it('is no instrument a member can play', () => expect(parseInstruments('Stimme 4', config)).toEqual([]));
});

describe('the Besetzung', () => {
	it('counts the voices, in whatever key they are there', () => {
		const text = instrumentationFromParts(teDeum.filter((each) => each.flex), config);
		expect(text).toContain('Stimme 1');
		const scored = readInstrumentation('Stimme 1 bis 5', config);
		expect(scored).toEqual([{ instrument: 'Stimme', numbers: [1, 2, 3, 4, 5] }]);
		expect(missingVoices(scored, teDeum, config)).toEqual([]);
		expect(missingVoices(scored, teDeum.filter((each) => !each.flex?.numbers.includes(2)), config)).toEqual([{ instrument: 'Stimme', numbers: [2] }]);
	});

	it('is for everyone in the table', () => {
		const scored = 'Stimme 1 bis 5';
		expect(scoredFor(scored, 'Klarinette', config)).toBe(true);
		expect(scoredFor(scored, 'Pauke', config)).toBe(false);
	});
});

describe('the rows on the piece page', () => {
	it('lists the voices in one key and says where the others are', () => {
		expect(flexKeys(teDeum)).toEqual(['B', 'C', 'Es', 'F']);
		const rows = flexRows(teDeum, 'B');
		expect(rows.map((row) => [row.number, row.parts.length, row.elsewhere])).toEqual([
			[1, 2, []],
			[2, 0, ['C']],
			[3, 0, ['C', 'Es', 'F']],
			[4, 1, []],
			[5, 2, []]
		]);
	});

	it('lists every file without a key chosen, one for two voices once', () => {
		expect(flexRows(teDeum).flatMap((row) => row.parts)).toHaveLength(teDeum.length - 1);
		expect(flexRows([part('Stimme 4 & 5 in C')], 'C').map((row) => row.number)).toEqual([4]);
	});

	it("opens in the member's key", () => {
		expect(flexKeyOf(parseInstruments('Trompete II', config)[0], config)).toBe('B');
		expect(flexKeyOf(parseInstruments('Pauke', config)[0], config)).toBeUndefined();
	});
});
