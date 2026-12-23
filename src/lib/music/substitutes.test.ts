import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { instrumentationFromParts, missingVoices, pickedVoices, readInstrumentation, scoredFor, scoredVoices, standInParts, voiceText, writeInstrumentation } from './instrumentation.ts';
import { buildCatalog } from './catalog.ts';
import { coverage, parseInstruments } from './my-parts.ts';
import { partBoard } from './part-board.ts';
import { createInstrumentMatcher, parsePartName } from './part-name.ts';
import { partSet } from './part-set.ts';
import { sectionsFromBesetzung } from './seating.ts';
import type { Part } from './types.ts';

/** Parts that stand in for another instrument or needn't be played (#457), from the file name to the seating plan. */

const matcher = createInstrumentMatcher(config.instruments);
const read = (name: string) => parsePartName(name, 'application/pdf', config.naming, matcher);
const part = (fileName: string): Part => {
	const { fileLabel: _, featured: __, unrecognized: ___, ...parsed } = read(fileName);
	return { ...parsed, id: fileName, fileName, mimeType: 'application/pdf', section: '' };
};
const parts = (...names: string[]) => names.map((name) => part(`${name}.pdf`));
const rewritten = (text: string) => writeInstrumentation(readInstrumentation(text, config));
const missing = (text: string, ...names: string[]) => missingVoices(readInstrumentation(text, config), parts(...names), config).map(voiceText);

describe('a part name', () => {
	const viola = { instrument: 'Viola', numbers: [] };
	it.each([
		['Violine 3 (für Bratsche)', [viola]],
		['Violine III statt Viola', [viola]],
		['Klavier ersetzt Harfe', [{ instrument: 'Harfe', numbers: [] }]],
		['Klavier für Harfe & Celesta', [{ instrument: 'Harfe', numbers: [] }, { instrument: 'Celesta', numbers: [] }]],
		['Trompete für Horn 2', [{ instrument: 'Horn', numbers: [2] }]],
		['Trompete (für Horn, T. 111-144)', [{ instrument: 'Horn', numbers: [], bars: [[111, 144]] }]],
		['Trompete für Horn Takt 4–8, 12 und 20-24', [{ instrument: 'Horn', numbers: [], bars: [[4, 8], [12, 12], [20, 24]] }]]
	])('%s says whom it stands in for', (name, replaces) => {
		const parsed = read(`${name}.pdf`);
		expect(parsed.replaces).toEqual(replaces);
		expect(parsed.unrecognized).toEqual([]);
		// Its own instrument stays what it is played on.
		expect(parsed.voices).toHaveLength(1);
	});

	it.each(['Schlagzeug ad lib.', 'Schlagzeug (optional)', 'Schlagzeug ad libitum'])('%s is optional', (name) => {
		expect(read(`${name}.pdf`)).toMatchObject({ optional: true, unrecognized: [], notes: ['ad lib.'] });
	});

	it('keeps the relation when the file is renamed to the convention', () => {
		const parsed = read('Trompete (statt Horn 2, Takt 111-144).pdf');
		const again = read(`${parsed.fileLabel} ${parsed.notes.join(' ')}.pdf`);
		expect(again.replaces).toEqual(parsed.replaces);
		expect(again.notes).toEqual(parsed.notes);
	});

	it('without such words stays an ordinary part', () => {
		expect(read('Violine 3.pdf')).not.toHaveProperty('replaces');
		expect(read('Trompete T 1.pdf')).not.toHaveProperty('replaces');
	});
});

describe('the Besetzung', () => {
	it.each([
		'Bratsche (auch Geige 3)',
		'Harfe (auch Klavier oder Celesta)',
		'Horn 1 & 2 in Es (auch Trompete, T. 111–144)',
		'Schlagwerk (ad lib.)',
		'Harfe (auch Klavier) (ad lib.)',
		'Horn 1; Horn 2 (auch Trompete, T. 4–8, 12)',
		'Pauke; Percussion 1: Triangel & Becken (ad lib.)'
	])('%s is read and written back the same, through the picker too', (text) => {
		expect(rewritten(text)).toBe(text);
		expect(writeInstrumentation(scoredVoices(pickedVoices(readInstrumentation(text, config))))).toBe(text);
	});

	it.each([
		['Harfe (oder Klavier)', 'Harfe (auch Klavier)'],
		['Horn (T. 111-144 auch Trompete)', 'Horn (auch Trompete, T. 111–144)'],
		['Viola (or Violin 3)', 'Bratsche (auch Geige 3)'],
		['Violine 3 (für Bratsche)', 'Bratsche (auch Geige 3)'],
		['Schlagzeug optional', 'Schlagwerk (ad lib.)'],
		// Added from the Stimmen board to one that lists the viola already.
		['Bratsche; Bratsche (auch Geige 3)', 'Bratsche (auch Geige 3)'],
		['Horn 1 & 2; Horn 2 (auch Trompete)', 'Horn 1; Horn 2 (auch Trompete)']
	])('%s becomes %s', (text, written) => {
		expect(rewritten(text)).toBe(written);
	});

	it('comes from the parts with the stand-in at the voice it plays', () => {
		expect(instrumentationFromParts(parts('Violine 1', 'Violine 2', 'Violine 3 für Bratsche', 'Viola', 'Schlagzeug ad lib'), config)).toBe('Geige 1 & 2; Bratsche (auch Geige 3); Schlagwerk (ad lib.)');
		expect(instrumentationFromParts(parts('Violine 3 für Bratsche'), config)).toBe('Bratsche (auch Geige 3)');
	});

	it('says a pianist may be needed for "Harfe (auch Klavier)"', () => {
		expect(scoredFor('Harfe (auch Klavier)', 'Klavier', config)).toBe(true);
		expect(scoredFor('Harfe', 'Klavier', config)).toBe(false);
	});
});

describe('missing parts', () => {
	it('are none where a stand-in plays the whole voice, named by the file or the Besetzung', () => {
		expect(missing('Bratsche', 'Violine 3 für Bratsche')).toEqual([]);
		expect(missing('Bratsche (auch Geige 3)', 'Violine 3')).toEqual([]);
		expect(missing('Horn 1 & 2', 'Horn 1', 'Trompete für Horn 2')).toEqual([]);
		expect(missing('Bratsche (auch Geige 3)', 'Violine 1')).toEqual(['Bratsche']);
	});

	it('still name a voice covered for some bars only, with who plays them', () => {
		expect(missing('Horn; Trompete', 'Trompete', 'Trompete für Horn T. 111-144')).toEqual(['Horn (auch Trompete, T. 111–144)']);
	});

	it('never name an optional voice', () => {
		expect(missing('Flöte; Schlagzeug (ad lib.)', 'Flöte')).toEqual([]);
	});

	it('do not take a stand-in for the part of its own instrument', () => {
		expect(missing('Klavier; Harfe', 'Klavier für Harfe')).toEqual(['Klavier']);
		// One piano part, and the piano has a voice of its own to play.
		expect(missing('Klavier; Harfe (auch Klavier)', 'Klavier')).toEqual(['Harfe']);
	});

	it('count as covered from another part in the programme check', () => {
		expect(coverage(parts('Violine 3 für Bratsche'), 'Viola', config)).toBe('shared');
		expect(coverage(parts('Trompete für Horn T. 4-8'), 'Horn', config)).toBe('none');
	});
});

describe('a player without a part of their own (#548)', () => {
	const offered = (plays: string, files: Part[], instrumentation?: string) =>
		standInParts(files, parseInstruments(plays, config)[0], config, instrumentation).map((each) => each.fileName.replace('.pdf', ''));

	it('is offered the one named to stand in', () => {
		expect(offered('Bratsche', parts('Violine 1', 'Violine 3 für Bratsche'))).toEqual(['Violine 3 für Bratsche']);
		expect(offered('Flöte', parts('Violine 1', 'Violine 3 für Bratsche'))).toEqual([]);
	});

	it('is offered the one the Besetzung names, unless that has its own voice to play', () => {
		expect(offered('Bratsche', parts('Violine 1', 'Violine 3'), 'Geige 1; Bratsche (auch Geige 3)')).toEqual(['Violine 3']);
		expect(offered('Harfe', parts('Klavier'), 'Klavier; Harfe (auch Klavier)')).toEqual([]);
		expect(offered('Harfe', parts('Klavier'), 'Harfe (auch Klavier, T. 4–8)')).toEqual([]);
	});

	it('gets none beside a part of their own or a shared one, but does beside a placeholder', () => {
		expect(offered('Bratsche', parts('Viola', 'Violine 3 für Bratsche'))).toEqual([]);
		expect(offered('Klarinette', parts('B-Stimmen', 'Oboe für Klarinette'))).toEqual([]);
		expect(offered('Bratsche', parts('Viola FEHLT', 'Violine 3 für Bratsche'))).toEqual(['Violine 3 für Bratsche']);
	});

	it('gets none for some bars only, for another number, or not in the archive itself', () => {
		expect(offered('Horn', parts('Trompete für Horn T. 111-144'))).toEqual([]);
		expect(offered('Horn 1', parts('Trompete für Horn 2'))).toEqual([]);
		expect(offered('Horn 2', parts('Trompete für Horn 2'))).toEqual(['Trompete für Horn 2']);
		expect(offered('Bratsche', parts('Violine 3 für Bratsche FEHLT'))).toEqual([]);
	});

	it('is offered one only for the movement that lacks theirs', () => {
		const inMovement = (section: string, ...names: string[]) => parts(...names).map((each) => ({ ...each, section }));
		const files = [...inMovement('1', 'Viola', 'Violine 3 für Bratsche'), ...inMovement('2', 'Violine 4 für Bratsche')];
		expect(offered('Bratsche', files)).toEqual(['Violine 4 für Bratsche']);
	});
});

it('the Stimmen board shows a stand-in at the voice it plays, not as a file nobody needs', () => {
	const board = partBoard(parts('Violine 1', 'Violine 3 für Bratsche', 'Viola'), 'Geige 1; Bratsche', config);
	expect(board.loose).toEqual([]);
	const viola = board.slots.find((slot) => slot.text === 'Bratsche')!;
	expect(viola.files.map((file) => file.id)).toEqual(['Viola.pdf']);
	expect(viola.standIns.map((file) => file.id)).toEqual(['Violine 3 für Bratsche.pdf']);
});

it('the seating plan gets no third violin section for a stand-in', () => {
	const sections = sectionsFromBesetzung({
		voices: readInstrumentation('Geige 1 & 2; Bratsche (auch Geige 3)', config),
		missing: [],
		familyOf: () => 'streicher',
		abbr: (name) => name,
		title: voiceText,
		soloLabel: 'Solo'
	});
	expect(sections.map((section) => section.id)).toEqual(['Geige:1', 'Geige:2', 'Viola']);
	expect(sections[2].title).toBe('Bratsche (auch Geige 3)');
});

describe('a printed set', () => {
	const violins = Array.from({ length: 8 }, () => ({ instrument: 'Geige', numbers: [] }));

	it('shares the violins out over their own parts, not the stand-in', () => {
		const set = partSet(parts('Violine 1', 'Violine 2', 'Violine 3 für Bratsche'), violins, config);
		expect(set.map((each) => each.players)).toEqual([4, 4, 0]);
		expect(partSet(parts('Violine 1', 'Violine 3 für Bratsche'), [{ instrument: 'Geige', numbers: [3] }], config).map((each) => each.players)).toEqual([0, 1]);
	});

	it('suggests no copies of an optional part', () => {
		expect(partSet(parts('Flöte ad lib'), [{ instrument: 'Flöte', numbers: [] }], config)[0]).toMatchObject({ players: 1, copies: 0 });
	});
});

it('is named on screen as the instruments are everywhere else', () => {
	const files = [{ id: 'v', name: 'Geige III für Viola.pdf', mimeType: 'application/pdf' }];
	const index = { version: 3 as const, archiveFolderId: 'a', builtAt: '', requestCount: 0, programs: [], categoryFiles: [], pieces: [{ folderId: 'p', name: 'Stück', programs: [], files }] };
	expect(buildCatalog(index, config).pieces[0].parts[0].notes).toEqual(['für Bratsche']);
	// The file keeps the config's words.
	expect(read('Geige III für Viola.pdf').notes).toEqual(['für Viola']);
});
