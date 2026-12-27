import { describe, expect, it } from 'vitest';
import type { WorkDetails } from './wikidata.ts';
import { bestOf, proposalsFrom, sameComposer, sameTitle, titleOf } from './work-lookup.ts';

const piece = { genres: ['Barock', 'Klassik', 'Romantik', 'Moderne', 'Filmmusik'], knownComposers: [] };
const work = (more: Partial<WorkDetails>): WorkDetails => ({ id: 'Q1', url: '', label: 'Finlandia', composers: ['Jean Sibelius'], kinds: [], ...more });
const best = (...args: Parameters<typeof proposalsFrom>) => Object.fromEntries(bestOf(proposalsFrom(...args)).map(({ field, value, source, sure }) => [field, [value, source, sure]]));

describe('proposals for a piece', () => {
	it('come from Wikidata first, and from IMSLP for what it lacks', () => {
		expect(best(work({}), { catalogue: 'Op. 26', seconds: 480, style: 'Romantic' }, piece)).toEqual({
			composer: ['Jean Sibelius', 'wikidata', true],
			composerFull: ['Jean Sibelius', 'wikidata', true],
			catalogue: ['Op. 26', 'imslp', true],
			genre: ['Romantik', 'imslp', true],
			// An arrangement is often shorter than the original: never ticked by itself.
			duration: ['8:00', 'imslp', false]
		});
		expect(best(work({ catalogue: 'Op. 26a' }), { catalogue: 'Op. 26' }, piece).catalogue).toEqual(['Op. 26a', 'wikidata', true]);
	});

	it('leave out a film’s own length', () => {
		const found = best(work({ kinds: ['Science-Fiction-Film'], duration: 7260 }), null, piece);
		expect(found.genre).toEqual(['Filmmusik', 'wikidata', true]);
		expect(found.duration).toBeUndefined();
	});

	it('name several composers as one list', () => {
		expect(best(work({ composers: ['Benny Andersson', 'Björn Ulvaeus'] }), null, piece).composer[0]).toBe('Benny Andersson, Björn Ulvaeus');
	});
});

describe('which work a piece is', () => {
	const works = (...labels: string[]) => labels.map((label, i) => ({ id: `Q${i}`, label }));

	it('is clear only with exactly one of that title', () => {
		expect(sameTitle('Finlandia', works('Finlandia op. 26', 'Finlandia-Hymne'))?.id).toBe('Q0');
		expect(sameTitle('Air', works('Air', 'Air'))).toBeUndefined();
		// The number counts, too.
		expect(sameTitle('Ungarischer Tanz Nr. 5', works('Ungarischer Tanz Nr. 6'))).toBeUndefined();
	});

	it('is another one when the composer is someone else', () => {
		expect(sameComposer('Sibelius', work({}))).toBe(true);
		expect(sameComposer(undefined, work({}))).toBe(true);
		expect(sameComposer('Edvard Grieg', work({}))).toBe(false);
	});
});

describe('titleOf', () => {
	it.each([
		['Finlandia op. 26', 'Finlandia'],
		['Toccata und Fuge d-Moll BWV 565', 'Toccata und Fuge d-Moll'],
		['Eine kleine Nachtmusik (KV 525)', 'Eine kleine Nachtmusik'],
		['die Moldau', 'Die Moldau'],
		['Star Wars', 'Star Wars']
	])('%s → %s', (label, title) => {
		expect(titleOf(label)).toBe(title);
	});
});
