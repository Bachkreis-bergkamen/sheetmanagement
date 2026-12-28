import { IMSLP_ORIGIN, imslpCatalogue, workUrl } from './imslp.ts';
import { KNOWN_COMPOSERS, type KnownComposer } from './known-composers.ts';
import { bare, distance, searchText } from './text.ts';

/**
 * Free search on IMSLP for a member's own scores (/ueben/eigene). IMSLP looks for the very words:
 * "dvorak" finds no Dvořák, "Cellokonzert" no Cello Concerto and "Symphony 5" no Symphony No.5.
 * So what was typed is put in IMSLP's spelling first.
 */

export interface FoundWork {
	/** "Cello Concerto, Op.104" */
	title: string;
	/** "Antonín Dvořák" */
	composer: string;
	url: string;
}

/** Surnames IMSLP writes another way than the archive. */
const ON_IMSLP: Record<string, string> = {
	Händel: 'Handel',
	Tschaikowsky: 'Tchaikovsky',
	Rachmaninow: 'Rachmaninoff',
	'Rimski-Korsakow': 'Rimsky-Korsakov',
	Prokofjew: 'Prokofiev',
	Schostakowitsch: 'Shostakovich',
	Strawinsky: 'Stravinsky',
	Chatschaturjan: 'Khachaturian',
	Bartholdy: 'Mendelssohn'
};

/** Composers people practise rather than play in the orchestra, whose accents are easily left out. */
const PRACTISED = ['Leoš Janáček', 'Bohuslav Martinů', 'Otakar Ševčík', 'Isaac Albéniz', 'Eugène Ysaÿe', 'Theobald Böhm', 'Jean Françaix', 'Friedrich Grützmacher', 'Ernő Dohnányi', 'Jenő Hubay', 'Cécile Chaminade', 'Joaquín Turina'].map(
	(name): KnownComposer => ({ name, surname: name.split(' ').at(-1)!, aliases: [], fullOnly: false })
);

/** Pop, rock, film and the like: under copyright, and names like "Queen" are words of titles too. */
const NOT_THERE = ['Filmmusik', 'Musical', 'Jazz', 'Rock', 'Pop', 'Weihnachten', 'Traditional'];
const COMPOSERS = [...KNOWN_COMPOSERS.filter(({ genre }) => !genre || !NOT_THERE.includes(genre)), ...PRACTISED];
const namesOf = ({ name, surname, aliases }: KnownComposer) => [name, surname, ...aliases].map(bare);

const INSTRUMENTS: Record<string, string> = {
	cello: 'cello', violoncello: 'cello', violin: 'violin', violine: 'violin', violinen: 'violin', geige: 'violin', geigen: 'violin', viola: 'viola', bratsche: 'viola', bratschen: 'viola',
	kontrabass: 'double bass', flöte: 'flute', flöten: 'flute', querflöte: 'flute', blockflöte: 'recorder', oboe: 'oboe', oboen: 'oboe', klarinette: 'clarinet', klarinetten: 'clarinet',
	fagott: 'bassoon', horn: 'horn', trompete: 'trumpet', trompeten: 'trumpet', posaune: 'trombone', posaunen: 'trombone', tuba: 'tuba', saxophon: 'saxophone', saxofon: 'saxophone',
	klavier: 'piano', orgel: 'organ', harfe: 'harp', gitarre: 'guitar', streich: 'string', bläser: 'wind'
};
const FORMS: Record<string, string> = {
	konzert: 'concerto', konzerte: 'concerto', sonate: 'sonata', sonaten: 'sonata', suite: 'suite', suiten: 'suite', trio: 'trio', quartett: 'quartet', quartette: 'quartet', quintett: 'quintet', sextett: 'sextet', oktett: 'octet'
};
const WORDS: Record<string, string> = {
	...INSTRUMENTS, ...FORMS, streicher: 'strings', sinfonie: 'symphony', sinfonien: 'symphony', symphonie: 'symphony', symphonien: 'symphony', ouvertüre: 'overture', ungarische: 'hungarian', ungarischer: 'hungarian', slawische: 'slavonic',
	tänze: 'dances', tanz: 'dance', rhapsodie: 'rhapsody', romanze: 'romance', variationen: 'variations', brandenburgische: 'brandenburg', brandenburgisches: 'brandenburg'
};
const LEFT_OUT = new Set('von für und mit aus in im der die das den dem des by for and with the a of ein eine noten stimme'.split(' '));

const KEYS: Record<string, string> = { h: 'B', b: 'B-flat', es: 'E-flat', as: 'A-flat', des: 'D-flat', ges: 'G-flat', fis: 'F-sharp', cis: 'C-sharp', gis: 'G-sharp' };

/** The composer one or two typed words mean; a slip of a letter counts in a longer name only. */
function composerIn(typed: string, slips: boolean): KnownComposer | undefined {
	const letters = bare(typed);
	if (letters.length < 4) return;
	return COMPOSERS.find((known) => namesOf(known).some((name) => (slips ? letters.length >= 6 && distance(letters, name) <= 1 : letters === name)));
}

/** "konzert" → "concerto", "cellokonzert" → "cello concerto"; undefined for a word that isn't German music vocabulary. */
function translated(word: string): string | undefined {
	if (Object.hasOwn(WORDS, word)) return WORDS[word];
	for (const [form, english] of Object.entries(FORMS)) {
		const before = word.endsWith(form) ? word.slice(0, -form.length) : '';
		if (before && Object.hasOwn(INSTRUMENTS, before)) return `${INSTRUMENTS[before]} ${english}`;
	}
}

interface Read {
	/** Words of the title, in English. */
	words: string[];
	/** Numbers and keys: "No.5", "Op.104", "B minor". */
	details: string[];
	composer?: string;
}

/** What the typed words mean, in IMSLP's spelling. */
function read(text: string): Read {
	const details: string[] = [];
	const rest = text
		.normalize('NFC')
		.replace(/[„“”"(),;:!?]/g, ' ')
		.replace(/(?<!\p{L})(ces|des|es|ges|as|fis|cis|gis|[a-h])[- ](dur|moll)(?!\p{L})/giu, (_, key: string, mode: string) => {
			details.push(`${KEYS[key.toLowerCase()] ?? key.toUpperCase()} ${mode.toLowerCase() === 'dur' ? 'major' : 'minor'}`);
			return ' ';
		})
		.replace(/(?<!\p{L})(?:opus|op|kv|k)\.?\s*\d+\p{L}?/giu, (number) => (details.push(imslpCatalogue(number)), ' '))
		.replace(/(?<!\p{L})(bwv|hwv|rv|twv|woo|d)\.?\s*(\d+)/giu, (_, list: string, number: string) => (details.push(`${list.toLowerCase() === 'woo' ? 'WoO' : list.toUpperCase()}${list.length === 1 ? '.' : ' '}${number}`), ' '))
		.replace(/(?<![\p{L}\d.])(?:(?:nr|no)\.?\s*)?(\d{1,2})\.?(?![\d\p{L}])/giu, (_, number: string) => (details.push(`No.${number}`), ' '));
	const typed = rest.split(/\s+/).filter(Boolean);

	let composer: KnownComposer | undefined;
	let at = -1;
	let length = 0;
	// The name in two words first ("Saint Saens"), then in one, then with a slip.
	for (const [size, slips] of [[2, false], [1, false], [1, true]] as const) {
		for (let i = 0; i + size <= typed.length && !composer; i++) {
			if (slips && translated(typed[i].toLowerCase())) continue;
			composer = composerIn(typed.slice(i, i + size).join(''), slips);
			if (composer) [at, length] = [i, size];
		}
	}
	const named = typed.filter((_, i) => i < at || i >= at + length || !composer);
	// "Antonin" would find no Antonín: the surname says enough, unless several share it.
	const shared = composer && COMPOSERS.filter(({ surname }) => surname === composer.surname).length > 1;
	const first = composer && !shared ? composer.name.split(' ').map(bare) : [];
	// Two words can be a first name and one of several who share the surname: both stay.
	if (shared && length === 2) named.push(typed[at]);
	const words = named.filter((word) => !LEFT_OUT.has(word.toLowerCase()) && !first.includes(bare(word))).map((word) => translated(word.toLowerCase()) ?? word);
	return { words, details, composer: composer && (ON_IMSLP[composer.surname] ?? composer.surname) };
}

/** The searches to try until one finds something: all that was typed, then without numbers and keys, then the very words. */
export function freeQueries(text: string): string[] {
	const { words, details, composer = '' } = read(text);
	const queries = [[...words, ...details, composer], [...words, composer], [text]].map((parts) => parts.join(' ').replace(/\s+/g, ' ').trim());
	return [...new Set(queries.filter(Boolean))];
}

/** "Cello Concerto, Op.104 (Dvořák, Antonín)" → title and composer; null for a page that isn't a work's. */
export function foundWork(page: string): FoundWork | null {
	const match = /^(.+?)\s*\(([^()]+)\)$/.exec(page);
	if (!match) return null;
	const [surname, ...first] = match[2].split(',').map((part) => part.trim());
	return { title: match[1], composer: [...first, surname].join(' '), url: workUrl(page) };
}

/**
 * The works among the pages found, the likeliest first. IMSLP also searches the pages' text, so
 * works that only mention the composer come too: those by them, then with most of the words in
 * the title, go first; of equals the shorter title.
 */
export function rankWorks(pages: string[], text: string): FoundWork[] {
	const { words, details, composer } = read(text);
	// A key counts as a whole ("B minor"), not by its letter.
	const wanted = [...words.flatMap((part) => part.split(' ')), ...details].map((part) => searchText(part));
	const score = (work: FoundWork) => {
		const title = ` ${searchText(work.title).replace(/[,()]/g, ' ')} `;
		// "No.1" must not count in "No.10".
		const hits = wanted.filter((word) => (/\d$/.test(word) ? title.includes(`${word} `) : title.includes(word))).length;
		return (composer && bare(work.composer).endsWith(bare(composer)) ? 100 : 0) + hits;
	};
	return pages
		.map(foundWork)
		.filter((work) => work !== null)
		.map((work) => ({ work, score: score(work) }))
		.sort((a, b) => b.score - a.score || a.work.title.length - b.work.title.length || a.work.title.localeCompare(b.work.title))
		.map(({ work }) => work);
}

/** IMSLP's own search with the same words, to look further there. */
export const searchThereUrl = (text: string) => `${IMSLP_ORIGIN}/index.php?${new URLSearchParams({ search: freeQueries(text)[0] ?? '', title: 'Special:Search' })}`;
