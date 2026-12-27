import { describe, expect, it } from 'vitest';
import { config } from '#lib/config/index.ts';
import { planFlexSave, readSettings } from '#lib/settings.ts';
import { addableInstruments, flexFromForm, flexScopes } from './flex-form.ts';
import { flexChanges, forEachOrchestra, forOrchestra, parseVoices, readFlexTable, withFlexSettings, writeFlexTable } from './flex-tables.ts';
import { matchParts, parseInstruments, playsFlex, wantedVoice } from './my-parts.ts';
import { createInstrumentMatcher, parsePartName } from './part-name.ts';
import { partSet } from './part-set.ts';
import type { Part } from './types.ts';

const matcher = createInstrumentMatcher(config.instruments);
const part = (fileName: string): Part => ({ ...parsePartName(`${fileName}.pdf`, 'application/pdf', config.naming, matcher), id: fileName, fileName, mimeType: 'application/pdf', section: '' });
const parts = [1, 2, 3, 4, 5].flatMap((n) => [part(`Stimme ${n} in C`), part(`Stimme ${n} in B`)]);
const own = (music: typeof config, instrument: string) => matchParts(parts, parseInstruments(instrument, music)[0], music).own.map((each) => each.fileName);

/** Celli on voice 5 everywhere, but on 3 in A, where the tubas play none. */
const settings = { all: { Violoncello: { key: 'C', voices: [5] } }, of: { A: { Violoncello: { key: 'C', voices: [3] }, Tuba: { key: 'C', voices: [] } } } };
const music = withFlexSettings(config, settings);

describe('the table as text', () => {
	it('is read as it was written', () => {
		const table = { 'Geige 2': { key: 'C', voices: [2, 3] }, Tuba: { key: 'C', voices: [] }, 'Alt-Saxophon': { key: 'Es', voices: [4] } };
		expect(writeFlexTable(table)).toBe('Geige 2 = C 2, 3\nTuba = C –\nAlt-Saxophon = Es 4');
		expect(readFlexTable(writeFlexTable(table))).toEqual(table);
		expect(readFlexTable('Quatsch; Tuba = C 12')).toEqual({});
	});

	it.each([['2, 3', [2, 3]], ['4 5', [4, 5]], ['2,2', [2]], ['–', []], ['-', []], ['0', undefined], ['zwei', undefined], ['', undefined]])('%j → %j', (text, voices) => expect(parseVoices(text)).toEqual(voices));
});

describe('the table per orchestra', () => {
	it('is the one for all, with what the orchestra does differently', () => {
		expect(own(music, 'Violoncello')).toEqual(['Stimme 5 in C']);
		expect(own(forOrchestra(music, 'EO'), 'Violoncello')).toEqual(['Stimme 5 in C']);
		expect(own(forOrchestra(music, 'A'), 'Violoncello')).toEqual(['Stimme 3 in C']);
		expect(own(forOrchestra(music, 'A'), 'Klarinette I')).toEqual(['Stimme 1 in B']);
	});

	it("goes by the member's orchestra where several play together", () => {
		expect(own(forOrchestra(music, 'EO, A', ['A']), 'Violoncello')).toEqual(['Stimme 3 in C']);
		expect(own(forOrchestra(music, 'EO, A', ['A', 'EO']), 'Violoncello')).toEqual(['Stimme 5 in C']);
		expect(own(forOrchestra(music, undefined, ['A']), 'Violoncello')).toEqual(['Stimme 3 in C']);
		// Helping out in an orchestra that isn't theirs: its table.
		expect(own(forOrchestra(music, 'A', ['EO']), 'Violoncello')).toEqual(['Stimme 3 in C']);
	});

	it('can say an instrument plays none', () => {
		expect(playsFlex('Tuba', music)).toBe(true);
		expect(playsFlex('Tuba', forOrchestra(music, 'A'))).toBe(false);
		expect(own(forOrchestra(music, 'A'), 'Tuba')).toEqual([]);
	});

	it('counts each player in their own orchestra for the Stimmensatz', () => {
		const cello = { instrument: 'Violoncello', numbers: [] };
		const set = partSet(parts, [{ ...cello, orchestras: ['EO'] }, { ...cello, orchestras: ['A'] }, { ...cello, orchestras: ['A'] }], music, 'EO, A');
		expect(set.filter((each) => each.players).map((each) => [each.label, each.players])).toEqual([['Stimme 3 in C', 2], ['Stimme 5 in C', 1]]);
	});

	it('is the same config while nothing was changed', () => {
		expect(withFlexSettings(config, {})).toBe(config);
		expect(forOrchestra(config, 'A')).toBe(config);
		expect(forEachOrchestra(config, [])).toEqual([config]);
		expect(forEachOrchestra(music, ['EO', 'A'])).toHaveLength(2);
	});
});

describe('the voice someone lacks', () => {
	it('is the first of theirs the piece has at all, in their key', () => {
		const lacks = (instrument: string, files = parts) => wantedVoice(files, parseInstruments(instrument, config)[0], config);
		expect(lacks('Alt-Saxophon')).toEqual({ instrument: 'Stimme', number: 2, key: 'Es' });
		expect(lacks('Kontrabass', parts.slice(0, 6))).toBeUndefined();
		expect(lacks('Alt-Saxophon', [])).toBeUndefined();
	});
});

describe('changing the table', () => {
	const rowOf = (orchestra: string, player: string) => flexScopes(config, settings).find((scope) => scope.orchestra === orchestra)?.rows.find((row) => row.player === player);

	it("shows what was chosen, and the table above where nothing was", () => {
		expect(rowOf('', 'Violoncello')).toMatchObject({ label: 'Cello', key: '', voices: '5', aboveKey: 'C', aboveVoices: '4, 5' });
		expect(rowOf('A', 'Violoncello')).toMatchObject({ voices: '3', aboveVoices: '5' });
		expect(rowOf('A', 'Tuba')).toMatchObject({ voices: '–', aboveVoices: '5' });
		expect(rowOf('EO', 'Violoncello')).toMatchObject({ voices: '', aboveVoices: '5' });
	});

	it('keeps only what differs, and every scope in a row of its own', () => {
		const rows = [
			{ player: 'Violoncello', key: '', voices: '5' },
			{ player: 'Geige 1', key: '', voices: '' },
			{ player: 'Tuba', key: '', voices: '-' },
			{ player: 'Flügelhorn', key: 'B', voices: '2' },
			{ player: '', key: 'C', voices: '' }
		];
		const checked = flexFromForm(rows, 'A', config, { all: settings.all });
		if ('invalid' in checked) throw new Error(checked.invalid);
		const changes = flexChanges(checked.table, checked.above);
		// Voice 5 is what the celli play anyway.
		expect(changes).toEqual({ Tuba: { key: 'C', voices: [] }, Flügelhorn: { key: 'B', voices: [2] } });
		const table = { rows: [{ row: 2, values: { key: 'Flexband-Stimmen', value: 'Violoncello = C 5' } }], missing: [] } as never;
		const plan = planFlexSave(table, 'A', changes);
		expect(plan).toEqual({ updates: [], append: [{ key: 'Flexband-Stimmen A', value: 'Tuba = C –\nFlügelhorn = B 2' }] });
		expect(planFlexSave(table, '', {})).toEqual({ updates: [{ row: 2, values: { value: '' } }], append: [] });
		expect(readSettings([{ values: { key: 'Flexband-Stimmen', value: 'Violoncello = C 5' } }, { values: plan.append[0] }]).flex).toEqual({ all: settings.all, of: { A: changes } });
	});

	it('names the first player whose voices make no sense', () => {
		expect(flexFromForm([{ player: 'Viola', key: '', voices: 'drei' }], '', config, {})).toEqual({ invalid: 'Bratsche' });
	});

	it('offers the instruments the table lacks', () => {
		const names = addableInstruments(config).map((instrument) => instrument.value);
		expect(names).toContain('Flügelhorn');
		expect(names).not.toContain('Geige');
	});
});
