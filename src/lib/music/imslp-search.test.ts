import { describe, expect, it } from 'vitest';
import { foundWork, freeQueries, rankWorks } from './imslp-search.ts';

describe('freeQueries', () => {
	it.each([
		['cello concerto von dvorak', 'cello concerto Dvořák'],
		['Dvorak Cellokonzert h-moll', 'cello concerto B minor Dvořák'],
		['Antonín Dvořák Cello Concerto op. 104', 'cello Concerto Op.104 Dvořák'],
		['Beethoven 5. Sinfonie', 'symphony No.5 Beethoven'],
		['symphony nr 5 beethoven', 'symphony No.5 Beethoven'],
		['Klarinettenkonzert Mozart KV 622', 'clarinet concerto K.622 Mozart'],
		['Peter Tschaikowsky Violinkonzert', 'violin concerto Tchaikovsky'],
		['saint saens cello', 'cello Saint-Saëns'],
		['Mendelssohn Bartholdy Violinkonzert', 'violin concerto Mendelssohn'],
		['bach cello suite bwv 1007', 'cello suite BWV 1007 Bach'],
		['sevcik', 'Ševčík'],
		['tschaikovsky rokoko', 'rokoko Tchaikovsky'],
		['Popper Hohe Schule', 'Popper Hohe Schule']
	])('puts "%s" in IMSLP’s spelling', (typed, query) => expect(freeQueries(typed)[0]).toBe(query));

	it('tries again without numbers and keys, then the very words', () => {
		expect(freeQueries('Dvorak Cellokonzert op 105')).toEqual(['cello concerto Op.105 Dvořák', 'cello concerto Dvořák', 'Dvorak Cellokonzert op 105']);
		expect(freeQueries('  ')).toEqual([]);
	});
});

describe('the works found', () => {
	it('reads title and composer from a page’s name, and leaves other pages out', () => {
		expect(foundWork('Cello Concerto, Op.104 (Dvořák, Antonín)')).toEqual({
			title: 'Cello Concerto, Op.104',
			composer: 'Antonín Dvořák',
			url: 'https://imslp.org/wiki/Cello_Concerto%2C_Op.104_(Dvo%C5%99%C3%A1k%2C_Anton%C3%ADn)'
		});
		expect(foundWork('Dvorak')).toBeNull();
	});

	it('puts the composer’s own works first, then those with the words in the title', () => {
		const pages = [
			'Analytical studies for Tchaikovsky\'s Violin Concerto, Op.19 (Ševčík, Otakar)',
			'Piano Concerto No.1, Op.23 (Tchaikovsky, Pyotr)',
			'Violin Concerto, Op.35 (Tchaikovsky, Pyotr)'
		];
		expect(rankWorks(pages, 'Violinkonzert Tschaikowsky').map(({ title }) => title)).toEqual(['Violin Concerto, Op.35', 'Piano Concerto No.1, Op.23', "Analytical studies for Tchaikovsky's Violin Concerto, Op.19"]);
		const numbered = ['Violin Concerto No.10 (Bach, X)', 'Violin Concerto No.1 in A minor (Bach, X)'];
		expect(rankWorks(numbered, 'Bach Violinkonzert 1')[0].title).toContain('No.1 ');
	});
});
