import { composersFor, fullComposer, isFullName, meansSame } from '#lib/music/composer-names.ts';
import { knownByName, KNOWN_COMPOSERS } from '#lib/music/known-composers.ts';
import { bare, searchText } from '#lib/music/text.ts';
import { suggestGenre } from '#lib/music/wikidata.ts';
import { parseContents } from './contents.ts';
import { joinList, listItems, splitList } from './lists.ts';

/**
 * "Komponisten vereinheitlichen" (#638): which spellings in the archive mean the same composer,
 * and which composers and genres could be filled in. Only proposals; the page shows them, and
 * saving goes through `server/composer-tidy.ts`.
 */

export interface TidyPiece {
	id: string;
	title: string;
	catalogue?: string;
	/** The archive's folder it lies in, e.g. "Weihnachtsstücke". */
	category?: string;
	/** From the folder's name. */
	folderComposer?: string;
	/** Its row in "Stücke". */
	composer?: string;
	contents?: string;
	genre?: string;
}

export interface Spelling {
	name: string;
	/** The titles it stands at. */
	at: string[];
}

export interface SpellingGroup {
	/** The suggested spelling; empty when there's none, or several (`choices`). */
	to: string;
	choices: string[];
	spellings: Spelling[];
}

export type FillField = 'composer' | 'genre';
export type FillSource = 'folder' | 'catalogue' | 'title' | 'composer' | 'archive' | 'wikidata';
export interface Fill {
	id: string;
	title: string;
	composer?: string;
	field: FillField;
	value: string;
	source?: FillSource;
}

/** Every spelling with where it stands: "Komponist", the songs of a medley, and guests' pieces in programmes. */
export function spellingsIn(pieces: TidyPiece[], guests: { title: string; composer?: string }[]): Spelling[] {
	const found = new Map<string, Set<string>>();
	const add = (names: string[], title: string) => {
		for (const name of names) if (bare(name)) found.set(name, (found.get(name) ?? new Set()).add(title));
	};
	for (const piece of pieces) {
		add(splitList(piece.composer), piece.title);
		for (const song of parseContents(piece.contents)) add(splitList(song.composer), piece.title);
	}
	for (const guest of guests) add(splitList(guest.composer), guest.title);
	return [...found].map(([name, titles]) => ({ name, at: [...titles] }));
}

/**
 * Spellings that mean the same composer, and lone ones the archive writes in full elsewhere.
 * `confirmed` were said to be right as they are, and are left alone.
 */
export function spellingGroups(spellings: Spelling[], confirmed: string[] = []): SpellingGroup[] {
	const groups = new Map<string, SpellingGroup>();
	const strangers: Spelling[] = [];
	for (const spelling of spellings) {
		if (confirmed.includes(spelling.name)) continue;
		const means = composersFor(spelling.name);
		if (!means.length) {
			strangers.push(spelling);
			continue;
		}
		const [to, key] = means.length === 1 ? [means[0], means[0]] : ['', `? ${bare(spelling.name)}`];
		const group = groups.get(key) ?? { to, choices: to ? [] : means, spellings: [] };
		group.spellings.push(spelling);
		groups.set(key, group);
	}
	// Names nobody listed: the archive's own fullest and most used spelling stands for the others.
	const weight = ({ name, at }: Spelling) => (isFullName(name) ? 1000 : 0) + at.length;
	const leaders: SpellingGroup[] = [];
	for (const spelling of strangers.sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name))) {
		const same = leaders.filter((group) => meansSame(spelling.name, group.spellings[0].name));
		if (same.length === 1) same[0].spellings.push(spelling);
		else leaders.push({ to: isFullName(spelling.name) ? spelling.name : '', choices: same.map((group) => group.to).filter(Boolean), spellings: [spelling] });
	}
	const uses = (group: SpellingGroup) => group.spellings.reduce((sum, { at }) => sum + at.length, 0);
	return [...groups.values(), ...leaders]
		.filter((group) => group.spellings.length > 1 || group.spellings[0].name !== group.to)
		.map((group) => ({ ...group, spellings: group.spellings.sort((a, b) => b.at.length - a.at.length) }))
		.sort((a, b) => Number(!a.to) - Number(!b.to) || uses(b) - uses(a) || a.spellings[0].name.localeCompare(b.spellings[0].name));
}

/** Catalogues that belong to one composer only. */
const CATALOGUES: [RegExp, string][] = [
	[/^BWV\b/i, 'Johann Sebastian Bach'],
	[/^KV\b/i, 'Wolfgang Amadeus Mozart'],
	[/^HWV\b/i, 'Georg Friedrich Händel'],
	[/^RV\b/i, 'Antonio Vivaldi'],
	[/^Hob\b/i, 'Joseph Haydn']
];

const CHRISTMAS = /weihnacht|christmas|xmas|bethlehem|rudolph|reindeer|stille nacht|silent night|merry gentlemen|sleigh|jingle|advent|\bcarol/;

/** Tunes known by their title alone, with composer and genre; only where the title can't mean another work. */
const WORKS: [RegExp, string, string][] = [
	[/\bpink panther\b/, 'Henry Mancini', 'Filmmusik'],
	[/\bstar wars\b/, 'John Williams', 'Filmmusik'],
	[/\bchronicles of narnia\b/, 'Harry Gregson-Williams', 'Filmmusik'],
	[/\bnew york,? new york\b/, 'John Kander', 'Filmmusik'],
	[/\bover the rainbow\b/, 'Harold Arlen', 'Filmmusik'],
	[/\bmamma mia\b/, 'ABBA', 'Musical'],
	[/\bseven nation army\b/, 'The White Stripes', 'Rock'],
	[/\bbeatlemania\b/, 'The Beatles', 'Pop'],
	[/\blet it snow\b/, 'Jule Styne', 'Weihnachten'],
	[/\brudolph the red-nosed reindeer\b/, 'Johnny Marks', 'Weihnachten'],
	[/\brock around the clock\b/, 'Max C. Freedman, Jimmy de Knight', 'Rock'],
	[/\bstar trek:? first contact\b/, 'Jerry Goldsmith', 'Filmmusik'],
	[/\bzooster.?s breakout\b/, 'Hans Zimmer', 'Filmmusik'],
	[/\bhava nagila\b/, 'Traditional', 'Volksmusik']
];

/** The composers a title names in full: "The Best of Green Day". Single words mean too many other things. */
function namedInTitle(title: string): string | undefined {
	const text = ` ${searchText(title).replace(/[^a-z0-9]+/g, ' ')} `;
	return KNOWN_COMPOSERS.find(({ name }) => name.includes(' ') && text.includes(` ${searchText(name).replace(/[^a-z0-9]+/g, ' ').trim()} `))?.name;
}

/** "Komponist" and "Genre" cells that are empty, with a suggestion where the archive itself gives one. */
export function fillIns(pieces: TidyPiece[], genres: string[]): Fill[] {
	const has = (name: string | undefined) => (name ? genres.find((genre) => bare(genre) === bare(name)) : undefined);
	// What each composer's pieces are elsewhere in the archive, most used first.
	const used = new Map<string, string[]>();
	const key = (name: string) => fullComposer(name) ?? name;
	for (const piece of pieces) for (const name of splitList(piece.composer)) used.set(key(name), [...(used.get(key(name)) ?? []), ...splitList(piece.genre)]);
	// A Christmas piece says nothing about the composer's others.
	const usual = (name: string) => {
		const all = (used.get(key(name)) ?? []).filter((genre) => bare(genre) !== 'weihnachten');
		return listItems(all).sort((a, b) => all.filter((each) => each === b).length - all.filter((each) => each === a).length)[0];
	};

	return pieces.flatMap((piece) => {
		const fills: Fill[] = [];
		const about = { id: piece.id, title: piece.title };
		const work = WORKS.find(([pattern]) => pattern.test(searchText(piece.title)));
		const songs = parseContents(piece.contents).flatMap((song) => splitList(song.composer));
		let composers = splitList(piece.composer).length ? splitList(piece.composer) : songs;
		if (!composers.length) {
			const byCatalogue = CATALOGUES.find(([pattern]) => pattern.test(piece.catalogue ?? ''))?.[1];
			const byTitle = work?.[1] ?? namedInTitle(piece.title);
			const [value, source]: [string, FillSource?] = piece.folderComposer
				? [joinList(splitList(piece.folderComposer).map(key)), 'folder']
				: byCatalogue
					? [byCatalogue, 'catalogue']
					: byTitle
						? [byTitle, 'title']
						: [''];
			fills.push({ ...about, field: 'composer', value, source });
			composers = splitList(value);
		}
		if (!piece.genre) {
			const christmas = CHRISTMAS.test(searchText(piece.title, piece.category)) && has('Weihnachten');
			const titled = has(work?.[2]) ?? suggestGenre({ title: piece.title, category: piece.category }, genres);
			const known = has(composers.map((name) => knownByName(key(name))?.genre).find(Boolean));
			const elsewhere = composers.map(usual).find(Boolean);
			const [value, source]: [string, FillSource?] = christmas
				? [christmas, 'title']
				: known
					? [known, 'composer']
					: elsewhere
						? [elsewhere, 'archive']
						: titled
							? [titled, 'title']
							: [''];
			fills.push({ ...about, composer: joinList(composers) || undefined, field: 'genre', value, source });
		}
		return fills;
	});
}

/** The list with each spelling replaced; undefined when none is in it. */
export function renameInList(text: string, to: Map<string, string>): string | undefined {
	const names = splitList(text);
	if (!names.some((name) => to.has(name) && to.get(name) !== name)) return undefined;
	return joinList(splitList(joinList(names.map((name) => to.get(name) ?? name))));
}

/** The same for the songs of a medley ("Habanera – Bizet"); titles and everything else stay as typed. */
export function renameInContents(text: string, to: Map<string, string>): string | undefined {
	const separator = /\r?\n/.test(text.trim()) ? /(\r?\n)/ : /(;)/;
	let changed = false;
	const result = text.split(separator).map((line) => {
		const composer = parseContents(line)[0]?.composer;
		const renamed = composer && renameInList(composer, to);
		if (!composer || !renamed) return line;
		changed = true;
		const at = line.lastIndexOf(composer);
		return line.slice(0, at) + renamed + line.slice(at + composer.length);
	});
	return changed ? result.join('') : undefined;
}
