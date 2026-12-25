import { bare } from './text.ts';

/**
 * Composers and bands orchestras play often, with the one spelling the archive uses: the full
 * name (#638). "Beethoven", "L. v. Beethoven" and "Ludwig van Bethoven" all mean the same entry.
 * Only a source of suggestions: nothing in the archive changes without a click.
 */
export interface KnownComposer {
	name: string;
	/** What most of their pieces are, in the words of the preset's genres. */
	genre?: string;
	/** Other spellings that letters alone don't give away. */
	aliases: string[];
	/** Found by the full name only: the surname alone means someone else. */
	fullOnly: boolean;
	/** The surname as people write it, where it isn't the last word. */
	surname: string;
}

/** Per genre: "Full Name | alias | alias"; "!" before a name whose surname alone means someone else, "[…]" the surname. */
const BY_GENRE: Record<string, string[]> = {
	Barock: [
		'Tomaso Albinoni', 'Johann Sebastian Bach', 'Dieterich Buxtehude', 'Marc-Antoine Charpentier', 'Arcangelo Corelli', 'François Couperin',
		'Georg Friedrich Händel | George Frideric Handel | Haendel', 'Jean-Baptiste Lully', 'Claudio Monteverdi', 'Johann Pachelbel', 'Henry Purcell',
		'Jean-Philippe Rameau', 'Heinrich Schütz', 'Gottfried Heinrich Stölzel', 'Georg Philipp Telemann', 'Giuseppe Torelli', 'Antonio Vivaldi'
	],
	Klassik: [
		'! Carl Philipp Emanuel Bach', '! Johann Christian Bach', 'Ludwig van Beethoven', 'Luigi Boccherini', 'Carl Ditters von Dittersdorf | Dittersdorf', 'Christoph Willibald Gluck',
		'François-Joseph Gossec', 'Joseph Haydn | Franz Joseph Haydn', '! Michael Haydn', 'Wolfgang Amadeus Mozart', '! Leopold Mozart', 'Antonio Salieri', 'Carl Stamitz'
	],
	Romantik: [
		'Hector Berlioz', 'Georges Bizet', 'Alexander Borodin', 'Johannes Brahms', 'Max Bruch', 'Anton Bruckner', 'Emmanuel Chabrier', 'Frédéric Chopin', 'Léo Delibes',
		'Paul Dukas', 'Antonín Dvořák', 'Edward Elgar', 'Gabriel Fauré', 'César Franck', 'Edvard Grieg', 'Engelbert Humperdinck', 'Franz Liszt', 'Hans Christian Lumbye',
		'Gustav Mahler', 'Jules Massenet', 'Felix Mendelssohn Bartholdy | Mendelssohn | Felix Mendelssohn [Mendelssohn]', '! Fanny Hensel',
		'Modest Mussorgsky | Moussorgsky | Mussorgski', 'Otto Nicolai', 'Jacques Offenbach', 'Sergei Rachmaninow | Rachmaninoff | Rachmaninov', 'Josef Gabriel Rheinberger',
		'Nikolai Rimski-Korsakow | Rimsky-Korsakov | Rimsky-Korsakow', 'Camille Saint-Saëns', 'Franz Schubert', 'Robert Schumann', '! Clara Schumann', 'Jean Sibelius',
		'Bedřich Smetana', 'Johann Strauss (Sohn) [Strauss]', 'Johann Strauss (Vater) [Strauss]', 'Richard Strauss', 'Franz von Suppé',
		'Pjotr Iljitsch Tschaikowsky | Tchaikovsky | Tschaikowski | Peter Iljitsch Tschaikowsky | Peter Tschaikowsky', 'Émile Waldteufel', 'Carl Maria von Weber'
	],
	Oper: ['Gaetano Donizetti', 'Charles Gounod', 'Emmerich Kálmán', 'Franz Lehár', 'Ruggero Leoncavallo', 'Pietro Mascagni', 'Giacomo Puccini', 'Gioachino Rossini | Gioacchino Rossini', 'Giuseppe Verdi', 'Richard Wagner'],
	Moderne: [
		'Samuel Barber', 'Béla Bartók', 'Benjamin Britten', 'Aaron Copland', 'Claude Debussy', 'Ludovico Einaudi', 'Manuel de Falla', 'Reinhold Glière', 'Gustav Holst',
		'Karl Jenkins', 'Aram Chatschaturjan | Aram Khachaturian | Khachaturian', 'Zoltán Kodály', 'Carl Orff', 'Arvo Pärt', 'Sergei Prokofjew | Prokofiev | Prokofieff', 'Maurice Ravel',
		'Ottorino Respighi', 'John Rutter', 'Erik Satie', 'Dmitri Schostakowitsch | Shostakovich | Schostakowitch', 'Igor Strawinsky | Stravinsky', 'Ralph Vaughan Williams | Vaughan Williams [Vaughan Williams]'
	],
	Filmmusik: [
		'John Barry', 'Klaus Badelt', 'Bill Conti', 'Ramin Djawadi', 'Danny Elfman', 'James Horner', 'Henry Mancini', 'Alan Menken', 'Ennio Morricone', 'John Powell',
		'Howard Shore', 'Alan Silvestri', 'John Williams', 'Hans Zimmer'
	],
	Musical: [
		'Leonard Bernstein', 'Jerry Bock', 'Frederick Loewe', 'Richard Rodgers', 'Claude-Michel Schönberg', 'Stephen Schwartz', 'Andrew Lloyd Webber | Lloyd Webber [Lloyd Webber]'
	],
	Jazz: ['Paul Desmond', 'Duke Ellington', 'George Gershwin', 'Scott Joplin', 'Glenn Miller'],
	Marsch: ['John Philip Sousa', 'Julius Fučík', 'Carl Teike'],
	Rock: [
		'Coldplay', 'Deep Purple', '! Freddie Mercury', 'Green Day', 'Imagine Dragons', 'Queen', 'The Verve', 'Toto', 'The White Stripes | White Stripes', 'U2'
	],
	Pop: [
		'ABBA', '! Bryan Adams', 'Adele', 'Aqua', 'Avicii', 'The Beatles | Beatles', 'Lady Gaga', '! Michael Jackson', '! Elton John', '! John Lennon', '! Bruno Mars | Brino Mars',
		'! Paul McCartney', 'Ed Sheeran', '! Robbie Williams | Robin Williams', '! Guy Chambers'
	],
	Weihnachten: ['Franz Xaver Gruber'],
	Traditional: ['Traditional | Trad. | Traditionell | Volksweise | Volkslied'],
	'': ['Leroy Anderson', '! Merle J. Isaac']
};

function parse(line: string, genre: string): KnownComposer {
	const fullOnly = line.startsWith('! ');
	const surname = /\[(.+)\]$/.exec(line)?.[1];
	const [name, ...aliases] = line.replace(/^! /, '').replace(/\s*\[.+\]$/, '').split('|').map((part) => part.trim());
	return { name, aliases, fullOnly, surname: surname ?? name.split(' ').at(-1)!, ...(genre && { genre }) };
}

export const KNOWN_COMPOSERS: readonly KnownComposer[] = Object.entries(BY_GENRE).flatMap(([genre, lines]) => lines.map((line) => parse(line, genre)));

const byName = new Map(KNOWN_COMPOSERS.flatMap((known) => [known.name, ...known.aliases].map((name) => [bare(name), known] as const)));

/** The composer this exact name stands for, whatever its accents, dots and capitals. */
export const knownByName = (name: string): KnownComposer | undefined => byName.get(bare(name));

/** The surname to sort, compare and shorten by: "Mendelssohn" for "Felix Mendelssohn Bartholdy". */
export function surnameOf(name: string): string {
	const known = knownByName(name);
	return known?.surname ?? name.replace(/\([^)]*\)/g, '').trim().split(/\s+/).at(-1) ?? '';
}
