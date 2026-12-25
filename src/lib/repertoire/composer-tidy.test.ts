import { describe, expect, it } from 'vitest';
import { fillIns, renameInContents, renameInList, spellingGroups, spellingsIn } from './composer-tidy.ts';

const piece = (title: string, rest = {}) => ({ id: title, title, ...rest });
const GENRES = ['Barock', 'Klassik', 'Romantik', 'Pop', 'Rock', 'Weihnachten', 'Marsch', 'Traditional'];

describe('spellings (#638)', () => {
	const groups = (names: string[], confirmed?: string[]) => spellingGroups(spellingsIn(names.map((composer, i) => piece(`T${i}`, { composer })), []), confirmed);

	it('puts the spellings of one composer together, under the full name', () => {
		expect(groups(['Beethoven', 'Ludwig van Beethoven', 'Beethoven', 'Edvard Grieg'])).toEqual([
			{ to: 'Ludwig van Beethoven', choices: [], spellings: [{ name: 'Beethoven', at: ['T0', 'T2'] }, { name: 'Ludwig van Beethoven', at: ['T1'] }] }
		]);
	});

	it('looks into lists, medleys and guests’ pieces', () => {
		const found = spellingsIn([piece('Choral', { composer: 'Bach, Mendelssohn' }), piece('Medley', { contents: 'Habanera – Bizet\nCan-Can (Offenbach)' })], [{ title: 'Abendlied', composer: 'Rheinberger' }]);
		expect(found.map(({ name }) => name)).toEqual(['Bach', 'Mendelssohn', 'Bizet', 'Offenbach', 'Rheinberger']);
	});

	it('takes the archive’s own fullest spelling for names nobody listed', () => {
		expect(groups(['Ray Parker JR.', 'Ray Parker Jr.', 'Ray Parker Jr.'])[0]).toMatchObject({ to: 'Ray Parker Jr.' });
		expect(groups(['Hidalgo', 'Susanne Hidalgo'])[0]).toMatchObject({ to: 'Susanne Hidalgo', spellings: [{ name: 'Susanne Hidalgo' }, { name: 'Hidalgo' }] });
	});

	it('asks instead of guessing, and not again once confirmed', () => {
		expect(groups(['Strauss', 'Hidalgo'])).toMatchObject([{ to: '' }, { to: '' }]);
		expect(groups(['Strauss', 'Hidalgo'], ['Strauss', 'Hidalgo'])).toEqual([]);
	});
});

describe('missing composers and genres (#638)', () => {
	const fills = (...pieces: ReturnType<typeof piece>[]) => fillIns(pieces, GENRES).map(({ field, value, source }) => [field, value, source]);

	it('suggests a composer from the folder, the catalogue or the title', () => {
		expect(fills(piece('Toccata', { folderComposer: 'Bach', genre: 'x' }))).toEqual([['composer', 'Johann Sebastian Bach', 'folder']]);
		expect(fills(piece('Ouvertüre', { catalogue: 'KV 492', genre: 'x' }))).toEqual([['composer', 'Wolfgang Amadeus Mozart', 'catalogue']]);
		expect(fills(piece('The Best of Green Day'))).toEqual([['composer', 'Green Day', 'title'], ['genre', 'Rock', 'composer']]);
		expect(fills(piece('Sparkasse', { genre: 'x' }))).toEqual([['composer', '', undefined]]);
	});

	it('suggests a genre from the title, the composer or their other pieces', () => {
		const known = { composer: 'Susanne Hidalgo' };
		expect(fills(piece('Christmas Piece', { composer: 'Mendelssohn' }))).toEqual([['genre', 'Weihnachten', 'title']]);
		expect(fills(piece('Elegie', { composer: 'Faure' }))).toEqual([['genre', 'Romantik', 'composer']]);
		expect(fills(piece('Tanz', known), piece('Lied', { ...known, genre: 'Pop' }))).toEqual([['genre', 'Pop', 'archive']]);
		expect(fills(piece('Folk Song', known))).toEqual([['genre', '', undefined]]);
	});

	it('knows a few tunes by their title, and takes no composer for a Christmas one', () => {
		const film = [...GENRES, 'Filmmusik'];
		expect(fillIns([piece('Pink Panther')], film).map(({ value }) => value)).toEqual(['Henry Mancini', 'Filmmusik']);
		const anderson = { composer: 'Leroy Anderson' };
		expect(fills(piece('Fiddle-Faddle', anderson), piece('Sleigh Ride', { ...anderson, genre: 'Weihnachten' }))).toEqual([['genre', '', undefined]]);
	});

	it('leaves a medley’s composers to its songs', () => {
		expect(fills(piece('Medley', { contents: 'Habanera – Bizet' }))).toEqual([['genre', 'Romantik', 'composer']]);
	});
});

describe('replacing a spelling', () => {
	const names = new Map([['Bach', 'Johann Sebastian Bach'], ['Bizet', 'Georges Bizet']]);
	it('changes whole names in a list, once each', () => {
		expect(renameInList('Bach, Mendelssohn', names)).toBe('Johann Sebastian Bach, Mendelssohn');
		expect(renameInList('Bach, Johann Sebastian Bach', names)).toBe('Johann Sebastian Bach');
		expect(renameInList('Johann Christian Bach', names)).toBeUndefined();
	});
	it('changes a song’s composer, never its title', () => {
		expect(renameInContents('Bach – Bach\n2. Habanera (Bizet)\nOhne', names)).toBe('Bach – Johann Sebastian Bach\n2. Habanera (Georges Bizet)\nOhne');
		expect(renameInContents('Habanera – Bizet; Air – Bach', names)).toBe('Habanera – Georges Bizet; Air – Johann Sebastian Bach');
		expect(renameInContents('Bach', names)).toBeUndefined();
	});
});
