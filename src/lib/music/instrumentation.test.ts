import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { instrumentationFromParts, missingVoices, pickedVoices, readInstrumentation, scoredFor, scoredVoices, tidyRecognised, unreadEntries, voiceCount, voiceText, withoutReported, writeInstrumentation } from './instrumentation.ts';
import { percentThere } from './percent-there.ts';
import { createInstrumentMatcher, parsePartName } from './part-name.ts';
import type { Part } from './types.ts';

const matcher = createInstrumentMatcher(config.instruments);
/** The Besetzung a list of names spells, one name per staff. */
const fromNames = (names: string[]) => readInstrumentation(names.join('\n'), config).map(voiceText).join('; ');
let next = 0;
/** A part as the catalog builds it from a file name. */
function part(fileName: string): Part {
	const parsed = parsePartName(fileName, 'application/pdf', config.naming, matcher);
	return { id: `f${next++}`, fileName, label: parsed.label, kind: parsed.kind, family: parsed.family, instruments: parsed.instruments, voices: parsed.voices, notes: parsed.notes, status: parsed.status, mimeType: 'application/pdf', section: '', order: parsed.order };
}

describe('instrumentationFromParts', () => {
	it('reads the Besetzung from the parts there are, numbers merged, generic parts with what they hold', () => {
		const parts = ['Partitur.pdf', 'Flöte 1.pdf', 'Flöte 2.pdf', 'Klarinette 1+2 in B.pdf', 'Percussion 1 - Triangel & Becken.pdf', 'Geige 1.pdf', 'Geige 2.pdf'].map(part);
		const text = instrumentationFromParts(parts, config);
		expect(text).toContain('Flöte 1 & 2');
		expect(text).toContain('Klarinette 1 & 2');
		expect(text).toMatch(/Percussion 1: Triangel & Becken/);
		expect(text).not.toMatch(/Partitur/);
	});

	it('keeps the key the parts are written in', () => {
		const parts = ['Horn 1 in Es.pdf', 'Horn 2 in Es.pdf', 'Horn 3 in F.pdf'].map(part);
		expect(instrumentationFromParts(parts, config)).toBe('Horn 1 & 2 in Es; Horn 3');
	});

	it('is empty without a part naming an instrument', () => {
		expect(instrumentationFromParts([part('Partitur.pdf')], config)).toBe('');
	});
});

describe('names as a score prints them', () => {
	it('reads the Italian names at the left of a classical score, one instrument each', () => {
		const labels = ['Allegro con brio', 'Flauto I, II', 'Oboi a 2', 'Clarinetti in B', 'Fagotti', 'Corni in F I. II.', 'Trombe in C', 'Timpani', 'Violino I', 'Violino II', 'Viola', 'Violoncello e Basso'];
		expect(fromNames(labels)).toBe(
			'Flöte 1 & 2; Oboe 1 & 2; Klarinette; Fagott; Horn 1 & 2; Trompete in C; Pauke; Geige 1 & 2; Bratsche; Cello; Kontrabass'
		);
	});

	it('finds nothing in a page of only titles and tempo words', () => {
		expect(fromNames(['Egmont', 'Ouvertüre', 'Ludwig van Beethoven', 'Sostenuto ma non troppo'])).toBe('');
	});

	it('reads the alto clarinet apart from the clarinet', () => {
		expect(fromNames(['Clarinetto in B', 'Clarinetto alto in Es'])).toBe('Klarinette; Altklarinette');
	});

	it('leaves the score itself out', () => {
		expect(fromNames(['Partitur', 'Violin 1'])).toBe('Geige 1');
	});
});

describe('tidyRecognised', () => {
	it('undoes the slips of text recognition, as it read a real score strip', () => {
		const read = ['Partitur', 'Egmor', 'Ottavino', 'Flauti a 2', 'Oboia 2', 'Clarinetti in Ba 2', 'Fagotti a 2', 'Corni in F 1. Il.', 'Trombe in C', 'Timpani', 'Violino |', 'Violino II', 'Viola', 'Violoncello e Basso', 'Demo-Noten - Sheetr'];
		expect(read.map(tidyRecognised).slice(4, 11)).toEqual(['Oboi a 2', 'Clarinetti in B a 2', 'Fagotti a 2', 'Corni in F 1. II.', 'Trombe in C', 'Timpani', 'Violino I']);
		expect(fromNames(read.map(tidyRecognised))).toBe(
			'Piccolo; Flöte 1 & 2; Oboe 1 & 2; Klarinette 1 & 2; Fagott 1 & 2; Horn 1 & 2; Trompete in C; Pauke; Geige 1 & 2; Bratsche; Cello; Kontrabass'
		);
	});

	it('leaves words that only end in "a" alone', () => {
		expect(tidyRecognised('Viola 2')).toBe('Viola 2');
	});
});

describe('readInstrumentation', () => {
	it('reads what the sheet says, in its own words or the score’s', () => {
		expect(readInstrumentation('Flöte 1 & 2; Oboe\nGeige 1 & 2; Violoncello', config).map(voiceText)).toEqual(['Flöte 1 & 2', 'Oboe', 'Geige 1 & 2', 'Cello']);
		expect(readInstrumentation('', config)).toEqual([]);
	});

	it('keeps a generic part with the instruments it names as one voice', () => {
		const voices = readInstrumentation('Percussion 1: Triangel & Becken; Percussion 2; Chor: Sopran & Alt; Percussion 1: Kuhglocke', config);
		expect(voices.map(voiceText)).toEqual(['Percussion 1: Triangel & Becken & Kuhglocke', 'Percussion 2', 'Chor: Sopran & Alt']);
		expect(writeInstrumentation(voices)).toBe('Percussion 1: Triangel & Becken & Kuhglocke; Percussion 2; Chor: Sopran & Alt');
	});
});

describe('missingVoices', () => {
	const voices = readInstrumentation('Flöte 1 & 2; Oboe; Geige 1 & 2; Bratsche; Violoncello; Kontrabass', config);

	it('names the instruments and numbers without a part', () => {
		const parts = [part('Flöte 1.pdf'), part('Geige 1.pdf'), part('Geige 2.pdf'), part('Viola.pdf'), part('Violoncello.pdf'), part('Kontrabass.pdf')];
		expect(missingVoices(voices, parts, config).map(voiceText)).toEqual(['Flöte 2', 'Oboe']);
	});

	it('counts a part for several instruments, and a shared part, for each', () => {
		const parts = [part('Flöte 1 & 2.pdf'), part('Oboe.pdf'), part('C-Stimmen.pdf'), part('Viola.pdf'), part('Violoncello & Kontrabass.pdf')];
		expect(missingVoices(voices, parts, config)).toEqual([]);
	});

	it('finds the generic part under its number', () => {
		const voices = readInstrumentation('Percussion 1: Triangel & Becken; Chor: Sopran & Alt', config);
		expect(missingVoices(voices, [part('Percussion I - Triangel & Becken.pdf')], config).map(voiceText)).toEqual(['Chor: Sopran & Alt']);
	});

	it('reads Mallet Percussion as a collective part, like Percussion', () => {
		const mallets = readInstrumentation('Mallet Percussion 1: Xylophon & Glockenspiel; Mallet Percussion 2: Marimba', config);
		expect(mallets.map(voiceText)).toEqual(['Mallet Percussion 1: Xylophon & Glockenspiel', 'Mallet Percussion 2: Marimba']);
		expect(missingVoices(mallets, [part('Mallet Percussion I - Xylophon & Glockenspiel.pdf')], config).map(voiceText)).toEqual(['Mallet Percussion 2: Marimba']);
	});

	it('keeps a soloist apart from the section, and finds the solo part', () => {
		const concerto = readInstrumentation('Solo Geige; Geige 1 & 2; Solo Klavier', config);
		expect(concerto.map(voiceText)).toEqual(['Solo Geige', 'Geige 1 & 2', 'Solo Klavier']);
		const parts = [part('Geige I.pdf'), part('Geige II.pdf'), part('Klavier.pdf')];
		// The violins' parts aren't the soloist's; the piano's only part is.
		expect(missingVoices(concerto, parts, config).map(voiceText)).toEqual(['Solo Geige']);
		expect(missingVoices(concerto, [...parts, part('@Geige.pdf')], config)).toEqual([]);
	});

	it('names only the clarinet whose part is missing', () => {
		const clarinets = readInstrumentation('Klarinette 1 & 2', config);
		expect(missingVoices(clarinets, [part('Klarinette in B 1.pdf')], config).map(voiceText)).toEqual(['Klarinette 2']);
	});

	describe('percussion in a collective part', () => {
		const missing = (besetzung: string, ...files: string[]) =>
			missingVoices(readInstrumentation(besetzung, config), files.map((file) => part(`${file}.pdf`)), config).map(voiceText);

		it('looks for the single instruments in a part that names none of them', () => {
			expect(missing('Pauke; Snare Drum; Bass Drum', 'Schlagwerk')).toEqual([]);
			expect(missing('Drumset; Triangel; Glockenspiel', 'Percussion')).toEqual([]);
			expect(missing('Percussion; Mallet Percussion: Glockenspiel; Pauke', 'Percussion', 'Pauke')).toEqual([]);
		});

		it('still misses what the part cannot have', () => {
			expect(missing('Pauke; Triangel', 'Klavier')).toEqual(['Pauke', 'Triangel']);
			expect(missing('Triangel; Becken', 'Percussion - Becken')).toEqual(['Triangel']);
			expect(missing('Drumset; Xylophon', 'Mallet Percussion')).toEqual(['Drumset']);
			expect(missing('Percussion 1 & 2', 'Percussion 1')).toEqual(['Percussion 2']);
			expect(missing('Mallet Percussion 1 & 2', 'Mallet Percussion 1')).toEqual(['Mallet Percussion 2']);
		});

		it('takes the part for only what the Besetzung says the percussion plays', () => {
			expect(missing('Percussion: Triangel & Becken; Mallet Percussion: Glockenspiel', 'Percussion')).toEqual(['Mallet Percussion: Glockenspiel']);
			expect(missing('Percussion: Röhrenglocken & Holzblock; Röhrenglocken', 'Percussion')).toEqual([]);
		});

		it('finds a collective voice in its instruments’ own parts', () => {
			expect(missing('Mallet Percussion: Glockenspiel & Xylophon', 'Glockenspiel', 'Xylophon')).toEqual([]);
			expect(missing('Mallet Percussion: Glockenspiel & Xylophon', 'Glockenspiel')).toEqual(['Mallet Percussion: Glockenspiel & Xylophon']);
		});
	});

	it('leaves out what is already reported missing', () => {
		const left = (besetzung: string, ...reported: string[]) => withoutReported(readInstrumentation(besetzung, config), reported, config).map(voiceText);
		expect(left('Klarinette 1 & 2; Oboe', 'Klarinette II')).toEqual(['Klarinette 1', 'Oboe']);
		expect(left('Klarinette 1; Oboe', 'Klarinette', '')).toEqual(['Oboe']);
	});
});

describe('voiceCount', () => {
	const count = (instrumentation: string | undefined, ...names: string[]) => voiceCount({ parts: names.map((name) => part(name)), sections: [] }, instrumentation, config);

	it('counts each numbered voice, but not the score or optional voices', () => {
		expect(count('Flöte 1 & 2; Oboe; Harfe (ad lib.)', 'Partitur.pdf', 'Flöte 1.pdf')).toEqual({ there: 1, total: 3 });
	});

	it('takes placeholders and empty files as missing, incomplete ones as there', () => {
		expect(count('Flöte; Oboe; Geige 1', 'Flöte - FEHLT', 'Oboe - LEER.pdf', 'Geige 1 - UNVOLLSTÄNDIG.pdf')).toEqual({ there: 1, total: 3 });
	});

	it('counts percussion as the completeness check does, in a collective part', () => {
		expect(count('Flöte; Oboe; Pauke; Triangel; Becken', 'Flöte.pdf', 'Schlagwerk.pdf')).toEqual({ there: 4, total: 5 });
	});

	it('says nothing without a Besetzung it can read', () => {
		expect(count(undefined, 'Flöte.pdf')).toBeUndefined();
		expect(count('noch klären', 'Flöte.pdf')).toBeUndefined();
	});

	it('rounds to 0 and 100 percent only when none or all are there', () => {
		expect([[0, 9], [1, 300], [2, 3], [299, 300], [9, 9]].map(([there, total]) => percentThere({ there, total }))).toEqual([0, 1, 67, 99, 100]);
	});
});

describe('a soloist in the instrument picker', () => {
	it('writes the soloist alone, or with the section that plays too', () => {
		const picked = pickedVoices(readInstrumentation('Solo Geige; Geige 1 & 2; Solo Klavier; Solo Flöte; Flöte', config));
		expect(picked.find((voice) => voice.instrument === 'Klavier')).toMatchObject({ solo: true, tutti: false });
		expect(writeInstrumentation(scoredVoices(picked))).toBe('Solo Geige; Geige 1 & 2; Solo Klavier; Solo Flöte; Flöte');
	});
});

describe('editing the Besetzung with the instrument picker', () => {
	it('writes it back as the sheet keeps it, the same instrument once', () => {
		expect(
			writeInstrumentation([
				{ instrument: 'Flöte', numbers: [1, 2] },
				{ instrument: 'Oboe', numbers: [] },
				{ instrument: '', numbers: [] }
			])
		).toBe('Flöte 1 & 2; Oboe');
	});

	it('keeps what it cannot read, as written', () => {
		expect(unreadEntries('Flöte 1 & 2; Theremin; Oboe', config)).toEqual(['Theremin']);
		expect(writeInstrumentation(readInstrumentation('Flöte 1 & 2; Theremin', config), ['Theremin'])).toBe('Flöte 1 & 2; Theremin');
	});
});

describe('generic parts in the instrument picker', () => {
	it('shows one row per instrument, with what each number names', () => {
		const picked = pickedVoices(readInstrumentation('Percussion 1: Triangel & Becken; Percussion 2; Flöte 1 & 2', config));
		expect(picked).toEqual([
			{ instrument: 'Percussion', numbers: [1, 2], held: { 1: ['Triangel', 'Becken'] } },
			{ instrument: 'Flöte', numbers: [1, 2], held: {} }
		]);
		expect(writeInstrumentation(scoredVoices(picked))).toBe('Percussion 1: Triangel & Becken; Percussion 2; Flöte 1 & 2');
	});

	it('writes a part without a number, and drops what a removed number named', () => {
		expect(writeInstrumentation(scoredVoices([{ instrument: 'Chor', numbers: [], held: { 0: ['Sopran', 'Alt'] } }]))).toBe('Chor: Sopran & Alt');
		expect(writeInstrumentation(scoredVoices([{ instrument: 'Percussion', numbers: [2], held: { 1: ['Triangel'] } }]))).toBe('Percussion 2');
	});
});

describe('the key a part is written in', () => {
	it('writes a key only when it isn’t the instrument’s usual one', () => {
		const voices = readInstrumentation('Horn 1 & 2 in Es; Horn in F 3; Klarinette 1 & 2 in B; Trompete in C', config);
		expect(voices.map(voiceText)).toEqual(['Horn 1 & 2 in Es', 'Horn 3', 'Klarinette 1 & 2', 'Trompete in C']);
	});

	it('reads the key as a score names it', () => {
		expect(readInstrumentation('Corno I, II in Es; Clarinetto in A a 2', config).map(voiceText)).toEqual(['Horn 1 & 2 in Es', 'Klarinette 1 & 2 in A']);
	});

	it('leaves the key out for an instrument that isn’t written in one', () => {
		expect(readInstrumentation('Flöte in C; Geige 1', config).map(voiceText)).toEqual(['Flöte', 'Geige 1']);
	});

	it('keeps the picker’s key for the soloist and the section', () => {
		const picked = pickedVoices(readInstrumentation('Solo Klarinette in A; Klarinette 1 & 2 in A', config));
		expect(picked).toEqual([{ instrument: 'Klarinette', numbers: [1, 2], held: {}, solo: true, tutti: true, key: 'A' }]);
		expect(writeInstrumentation(scoredVoices(picked))).toBe('Solo Klarinette in A; Klarinette 1 & 2 in A');
		expect(writeInstrumentation(scoredVoices([{ instrument: 'Horn', numbers: [1, 2], held: {} }]))).toBe('Horn 1 & 2');
	});

	it('keeps each number in its own key when an instrument’s parts are in two', () => {
		for (const text of ['Horn 1 & 2; Horn 3 & 4 in Es', 'Horn 1 & 2 in Es; Horn 3 & 4', 'Solo Horn; Horn 1 & 2 in Es', 'Solo Horn in Es; Horn 1 & 2']) {
			expect(writeInstrumentation(scoredVoices(pickedVoices(readInstrumentation(text, config))))).toBe(text);
		}
	});
});

describe('scoredFor', () => {
	it('knows a flute sits out a string serenade, and a violin plays it (#506)', () => {
		const strings = 'Geige 1 & 2, Bratsche, Cello, Kontrabass';
		expect(scoredFor(strings, 'Flöte', config)).toBe(false);
		expect(scoredFor(strings, 'Geige', config)).toBe(true);
	});

	it('can’t tell without a Besetzung it reads', () => {
		expect(scoredFor(undefined, 'Flöte', config)).toBeUndefined();
		expect(scoredFor('   ', 'Flöte', config)).toBeUndefined();
	});
});

describe('names in other languages and combinations', () => {
	it.each([
		['Alto Saxophone', 'Alt-Saxophon'],
		['Saxophone ténor', 'Tenor-Saxophon'],
		['Clarinettes en Si b', 'Klarinette'],
		['Cor en Mi♭', 'Horn in Es'],
		['Alto Flute', 'Altflöte'],
		['Flauto piccolo', 'Piccolo'],
		['Eb Clarinet', 'Es-Klarinette'],
		['Altos', 'Bratsche'],
		['Soprano; Alto; Tenor', 'Sopran; Alt; Tenor']
	])('%s → %s', (written, besetzung) => expect(readInstrumentation(written, config).map(voiceText).join('; ')).toBe(besetzung));

	it('doesn’t take a piano reduction for a piano part', () => {
		expect(fromNames(['Piano Reduction', 'Piano'])).toBe('Klavier');
	});
});
