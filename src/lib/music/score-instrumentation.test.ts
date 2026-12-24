import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { completeFromParts, tidyName, voicesFromPage, writeVoices } from './score-instrumentation.ts';
import type { ScorePage, Word } from './score-names.ts';
import { readInstrumentation, voiceText } from './instrumentation.ts';

/** Text at a place on an A4 page read at 1980 × 2800, letter by letter about as wide as print. */
const at = (text: string, x: number, y: number, size = 26): Word[] => {
	let left = x;
	return text.split(' ').map((word) => {
		const box = { text: word, x0: left, y0: y, x1: left + word.length * size * 0.55, y1: y + size };
		left = box.x1 + size * 0.4;
		return box;
	});
};
const page = (...words: Word[][]): ScorePage => ({ width: 1980, height: 2800, words: words.flat() });
/** A column of the cover's list: the copies, then the name. */
const column = (x: number, entries: string[]) =>
	entries.flatMap((entry, i) => {
		const [copies, ...rest] = entry.split(' ');
		const name = rest.join(' ');
		return /^[\dIl|]+$/.test(copies) ? [...at(copies, x, 900 + i * 42), ...at(name, x + 45, 900 + i * 42)] : at(entry, x + 70, 900 + i * 42);
	});
const staves = (names: string[], x = 100) => names.flatMap((name, i) => at(name, x, 300 + i * 110));
const read = (scorePage: ScorePage) => {
	const found = voicesFromPage(scorePage, config);
	return found && { kind: found.kind, text: writeVoices(found.voices) };
};

describe('the list of parts on a cover', () => {
	it('takes the number before a name as copies, not as the part number', () => {
		// "Klarinette 8" and "Kontrabass 7" were in the archive from lists like this one.
		const cover = page(
			column(290, ['1 Conductor', '1 1st Flute', '1 2nd Flute', '2 Oboe', '1 1st Bb Clarinet', '1 2nd Bb Clarinet', '2 Bassoon', '1 Bb Bass Clarinet', '4 F Horn']),
			column(870, ['1 1st Bb Trumpet', '1 2nd Bb Trumpet', '3 Trombone', '1 Tuba', '1 Drumset (Optional)', '1 Mallet Percussion', '(Bells)', '2 Percussion', '(Suspended Cymbal,', 'Tambourine)']),
			column(1405, ['1 Piano (Optional)', '8 1st Violin', '8 2nd Violin', '5 3rd Violin (Viola T.C.)', '5 Viola', '5 Cello', '5 String Bass'])
		);
		expect(read(cover)).toEqual({
			kind: 'list',
			text:
				'Flöte 1 & 2; Oboe; Klarinette 1 & 2; Fagott; Bassklarinette; Horn; Trompete 1 & 2; Posaune; Tuba; Drumset (ad lib.); ' +
				'Mallet Percussion: Glockenspiel; Percussion: Hängendes Becken & Tamburin; Klavier (ad lib.); Geige 1 & 2; Bratsche (auch Geige 3); Cello; Kontrabass'
		});
	});

	it('reads it with the slips of text recognition', () => {
		const cover = page(
			column(80, ['2 C Flute', '2 Oboe', 'I Ist Bb Clarinet', 'I 2nd B> Clarinet', '| E> Alto Saxophone', '2 Bassoon', '4 HorninF']),
			column(700, ['I Ist Trumpet', 'I 2nd Trumpet', '3 Trombonc', '8 IstViolin', '8 2ndViolin', '5 Viola', '5 Cello'])
		);
		expect(read(cover)?.text).toBe('Flöte; Oboe; Klarinette 1 & 2; Alt-Saxophon; Fagott; Horn; Trompete 1 & 2; Posaune; Geige 1 & 2; Bratsche; Cello');
	});
});

describe('a list whose numbers of copies were not recognised', () => {
	const names = [
		...column(327, ['Conductor', '1st Flute', '2nd Flute', 'Oboe', '1st Bb Clarinet', '2nd Bb Clarinet', 'Bassoon', 'F Horn']),
		...column(842, ['1st Bb Trumpet', '2nd Bb Trumpet', 'Trombone', 'Tuba', 'Percussion (Snare Drum,', 'Bass Drum)']),
		...column(1375, ['1st Violin', '2nd Violin', '3rd Violin (Viola T.C.)', 'Viola', 'Cello', 'String Bass'])
	];

	it('is still read as a list, in all its columns', () => {
		expect(read(page(names))).toEqual({
			kind: 'list',
			text: 'Flöte 1 & 2; Oboe; Klarinette 1 & 2; Fagott; Horn; Trompete 1 & 2; Posaune; Tuba; Percussion: Snare Drum & Bass Drum; Geige 1 & 2; Bratsche (auch Geige 3); Cello; Kontrabass'
		});
	});

	it('is no row of staves when only its left column is seen', () => {
		expect(read(page(column(200, ['Conductor', 'Flute', 'Oboe', 'Clarinet', 'Bassoon', 'Horn'])))).toBeUndefined();
	});
});

describe('the names beside the first staves', () => {
	it('takes the numbers above and below a name', () => {
		const score = page(
			...[at('Flutes', 100, 380), at('I', 225, 335), at('II', 225, 425), at('Oboe', 100, 540)],
			...[at('Bb Clarinets', 100, 700), at('I', 280, 655), at('II', 280, 745), at('Bassoon', 100, 830), at('(Bb Bass Clarinet)', 100, 862)],
			...[at('Violins', 100, 2060), at('II', 235, 2110), at('Viola', 100, 2225), at('(Violin 111)', 100, 2258), at('Cello', 100, 2350), at('String Bass', 100, 2458)]
		);
		expect(read(score)).toEqual({ kind: 'staves', text: 'Flöte 1 & 2; Oboe; Klarinette 1 & 2; Fagott; Bassklarinette; Geige 1 & 2; Bratsche (auch Geige 3); Cello; Kontrabass' });
	});

	it('leaves the time signature beside the staves alone', () => {
		// "Geige 4; Bratsche 4; Cello 4; Kontrabass 4": the lower 4 of a 4/4, in the archive five times.
		const names = ['Flöte', 'Fagott', 'Violine I', 'Violine II', 'Viola', 'Violoncello', 'Kontrabass'];
		const digits = names.flatMap((_, i) => [...at('4', 260, 280 + i * 110, 30), ...at('4', 260, 312 + i * 110, 30)]);
		expect(read(page(staves(names), digits))?.text).toBe('Flöte; Fagott; Geige 1 & 2; Bratsche; Cello; Kontrabass');
	});

	it('reads the saxophones as such, not as violas', () => {
		expect(read(page(staves(['Flute', 'Alto Saxophone', 'Tenor Saxophone', 'Violins', 'Viola'])))?.text).toBe('Flöte; Alt-Saxophon; Tenor-Saxophon; Geige; Bratsche');
		expect(read(page(staves(['Flûtes', 'Saxophone alto', 'Cor en Fa', 'Violons', 'Alti', 'Violoncelles'])))?.text).toBe('Flöte; Alt-Saxophon; Horn; Geige; Bratsche; Cello');
	});

	it('takes a lone alto or tenor for the saxophone or trombone it is, not for a singer', () => {
		expect(read(page(staves(['Flute', 'Alto Saxophone', 'Tenor', 'Trombone', 'Violins', 'Cello'])))?.text).toBe('Flöte; Alt-Saxophon; Tenor-Saxophon; Posaune; Geige; Cello');
		expect(read(page(staves(['Flöte', 'Trompete', 'Alt', 'Tenor', 'Pauke', 'Violine', 'Cello'])))?.text).toBe('Flöte; Trompete; Pauke; Geige; Cello');
		expect(read(page(staves(['Flöte', 'Violine', 'Sopran', 'Alt', 'Tenor', 'Cello'])))?.text).toBe('Flöte; Geige; Sopran; Alt; Tenor; Cello');
	});

	it('takes the conductor beside the piano for no instrument', () => {
		expect(read(page(staves(['Piano Full Score', 'Violin I', 'Viola', 'Cello', 'Bass'])))?.text).toBe('Klavier; Geige; Bratsche; Cello; Kontrabass');
	});

	it('knows the French viola by the violin above it', () => {
		expect(read(page(staves(['Hautbois 1-2', 'Violon I', 'Violon II', 'Alto', 'Violoncelle', 'Contrebasse'])))?.text).toBe('Oboe 1 & 2; Geige 1 & 2; Bratsche; Cello; Kontrabass');
	});

	it.each([
		[['Clarinet B b 1-2', 'Trumpet B b 1', 'Trumpet B b 2-3'], 'Klarinette 1 & 2; Trompete 1 & 2 & 3'],
		// Digits of a triplet or a time signature beside instruments with one part.
		[['Timpani 3', 'Harp 3', 'Cello 2'], 'Pauke; Harfe; Cello'],
		[['Alto Saxophone |', '2nd Clarinet'], 'Alt-Saxophon; Klarinette 1 & 2'],
		[['Violin II (16)', 'Double Bass (8)'], 'Geige 1 & 2; Kontrabass'],
		[['Violin 1', 'Violin 2', 'Violin 3 (same as viola part)', 'Viola'], 'Geige 1 & 2; Bratsche (auch Geige 3)'],
		[['Bassoon (Bb Bass Cla'], 'Fagott; Bassklarinette'],
		[['Trombe in C', 'Alto.', 'Tromboni.'], 'Trompete in C; Posaune']
	])('reads %j', (names, besetzung) => {
		// With enough around them to be a score's first page.
		const text = read(page(staves(['Flute', 'Oboe', 'Tuba', 'Celesta', ...names])))?.text;
		expect(text).toBe(`Flöte; Oboe; Tuba; Celesta; ${besetzung}`);
	});

	it('joins a name on two lines', () => {
		expect(read(page(staves(['Flute', 'Oboe', 'Bassoon', 'Viola']), at('Bb Bass', 100, 900), at('Clarinet', 100, 930)))?.text).toBe('Flöte; Oboe; Fagott; Bratsche; Bassklarinette');
	});

	it('reads no Besetzung off a page of text', () => {
		const text = ['This medley may be performed by strings alone,', 'or with any number of added winds or percussion.', 'If a drumset is not available, you may wish to', 'assign the snare part to one percussionist, and', 'the bass drum part to another.'];
		expect(read(page(...text.map((line, i) => at(line, 100, 1500 + i * 40))))).toBeUndefined();
	});
});

describe('tidyName', () => {
	it.each([
		['IstViolin', '1st Violin'],
		['HorninF', 'Horn in F'],
		['8p CLARINETS', 'Bb CLARINETS'],
		['Oboes 1, 11', 'Oboes 1, II'],
		['Violin lll', 'Violin III'],
		['Trombonc', 'trombone']
	])('%s → %s', (text, tidy) => expect(tidyName(text, config).replace(/\s+/g, ' ')).toBe(tidy));
});

describe('completeFromParts', () => {
	const complete = (score: string, parts: string) => completeFromParts(readInstrumentation(score, config), parts, config).map(voiceText).join('; ');

	it('takes numbers from the parts where the score has none', () => {
		expect(complete('Flöte; Klarinette; Geige; Cello', 'Flöte 1 & 2; Klarinette 2; Geige 1 & 2; Cello')).toBe('Flöte 1 & 2; Klarinette 1 & 2; Geige 1 & 2; Cello');
	});

	it('keeps what the score has and no part is there for', () => {
		expect(complete('Flöte 1 & 2; Tuba; Geige 1 & 2', 'Flöte 1; Geige 1')).toBe('Flöte 1 & 2; Tuba; Geige 1 & 2');
	});

	it('adds an instrument with a part that the score leaves out', () => {
		expect(complete('Flöte; Geige 1 & 2', 'Flöte; Alt-Saxophon; Geige 1 & 2')).toBe('Flöte; Alt-Saxophon; Geige 1 & 2');
	});

	it('adds the timpani to a percussion that says what else it plays', () => {
		const score = readInstrumentation('Flöte; Percussion: Snare Drum & Bass Drum', config);
		expect(writeVoices(completeFromParts(score, 'Flöte; Pauke', config))).toBe('Flöte; Pauke; Percussion: Snare Drum & Bass Drum');
	});

	it('doesn’t add what stands in or is there already under a general name', () => {
		expect(complete('Percussion: Triangel & Becken; Geige 1 & 2; Bratsche (auch Geige 3)', 'Schlagwerk; Triangel; Geige 1 & 2 & 3; Bratsche')).toBe(
			'Percussion: Triangel & Becken; Geige 1 & 2; Bratsche (auch Geige 3)'
		);
	});

	it('puts what it adds where the orchestra has it, also when the score was read for the strings only', () => {
		expect(complete('Geige 1 & 2; Bratsche; Kontrabass', 'Cello; Pauke; Horn; Flöte')).toBe('Flöte; Horn; Pauke; Geige 1 & 2; Bratsche; Cello; Kontrabass');
	});

	it('leaves out a general saxophone where the parts name them', () => {
		expect(complete('Flöte; Saxophon; Geige', 'Alt-Saxophon; Tenor-Saxophon')).toBe('Flöte; Alt-Saxophon; Tenor-Saxophon; Geige');
	});

	it('goes by the parts alone without a score, first voices without a part included', () => {
		expect(complete('', 'Fagott 2; Horn 3 & 4; Klarinette 4')).toBe('Fagott 1 & 2; Horn 1 & 2 & 3 & 4; Klarinette 4');
	});
});
