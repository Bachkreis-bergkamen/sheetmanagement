import { describe, expect, it } from 'vitest';
import { composersFor, fullComposer, isFullName } from './composer-names.ts';
import { KNOWN_COMPOSERS, surnameOf } from './known-composers.ts';
import { bare } from './text.ts';

describe('which composer a spelling means (#638)', () => {
	it.each([
		['Beethoven', 'Ludwig van Beethoven'],
		['L. v. Beethoven', 'Ludwig van Beethoven'],
		['J. S. Bach', 'Johann Sebastian Bach'],
		['Faure', 'Gabriel Fauré'],
		['Haendel', 'Georg Friedrich Händel'],
		['Mendelssohn', 'Felix Mendelssohn Bartholdy'],
		['Tchaikovsky', 'Pjotr Iljitsch Tschaikowsky'],
		['Anderson', 'Leroy Anderson'],
		['Brino Mars', 'Bruno Mars'],
		['PaulMcCartney', 'Paul McCartney'],
		['Robin Williams', 'Robbie Williams'],
		['Abba', 'ABBA'],
		['Johann Christian Bach', 'Johann Christian Bach']
	])('%s → %s', (name, full) => expect(fullComposer(name)).toBe(full));

	it('leaves strangers and first names alone', () => {
		for (const name of ['Barry Hilbert', 'Hugh Martin', 'John', 'Mars', 'C. Kocher', 'Ralph Blane', '-', '']) expect(composersFor(name)).toEqual([]);
	});

	it('names everyone a surname can mean, instead of choosing', () => {
		expect(composersFor('Johann Strauss')).toEqual(['Johann Strauss (Sohn)', 'Johann Strauss (Vater)']);
		expect(composersFor('Strauss')).toHaveLength(3);
		expect(fullComposer('Strauss')).toBeUndefined();
	});

	it('finds every known composer under their own name only', () => {
		expect(new Set(KNOWN_COMPOSERS.map(({ name }) => bare(name))).size).toBe(KNOWN_COMPOSERS.length);
		for (const { name } of KNOWN_COMPOSERS) expect(composersFor(name)).toEqual([name]);
	});

	it('knows a full name from a surname, and the surname of a full name', () => {
		expect(['Ludwig van Beethoven', 'ABBA', 'Philip Gordon'].map(isFullName)).toEqual([true, true, true]);
		expect(['Beethoven', 'J. Bach'].map(isFullName)).toEqual([false, false]);
		expect(['Felix Mendelssohn Bartholdy', 'Johann Strauss (Vater)', 'Philip Gordon'].map(surnameOf)).toEqual(['Mendelssohn', 'Strauss', 'Gordon']);
	});
});
