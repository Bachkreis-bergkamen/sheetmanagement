import { fullComposer } from './composer-names.ts';
import { knownByName, surnameOf } from './known-composers.ts';
import { searchText } from './text.ts';
import { splitList } from '#lib/repertoire/lists.ts';

/**
 * Which of YouTube's hits is a recording of a piece: the words of its title, who wrote or
 * arranged it, and nothing that only teaches or imitates it. Only a proposal; a person listens
 * and says so.
 */

export interface Video {
	id: string;
	title: string;
	channel: string;
	seconds: number;
}

export interface FoundRecording extends Video {
	/** Title and composer (or arranger) are both named: chosen until someone says otherwise. */
	fits: boolean;
	/** Its length can stand for the piece's: not when the archive has another arrangement than the one that plays. */
	lengthFits: boolean;
}

export interface PieceToHear {
	title: string;
	composer?: string;
	arranger?: string;
}

const MAX_SHOWN = 3;
const SHORTEST = 45;
const LONGEST = 100 * 60;

/** Forms in one spelling, so "Egmont-Ouvertüre" and "Egmont Overture" are the same words. */
const FORMS: [RegExp, string][] = [
	[/^(ouverture|overture|uberture|overtura)$/, 'overture'],
	[/^(marsch|march|marche)$/, 'march'],
	[/^(sinfonie|symphonie|symphony|sinfonia)$/, 'symphony'],
	[/^(tanz|dance|danse)$/, 'dance'],
	[/^(tanze|dances|danses)$/, 'dances'],
	[/^(walzer|waltz|valse)$/, 'waltz'],
	[/^(konzert|concerto|concert)$/, 'concerto'],
	[/^(kanon|canon)$/, 'canon'],
	[/^(choral|chorale)$/, 'chorale'],
	[/^(menuett|minuet|menuet)$/, 'minuet'],
	[/^(thema|theme)$/, 'theme']
];
const FILLER = new Set('nr no op opus aus from der die das the a an of und and in im for fur le la les de du'.split(' '));
/** A title of these alone may be any of a composer's many. */
const VAGUE = new Set(['march', 'dance', 'dances', 'waltz', 'concerto', 'chorale', 'minuet', 'theme', 'gavotte', 'suite', 'medley', 'lied', 'song', 'symphony', 'overture']);
/** Lessons, sing-alongs and versions no orchestra plays. */
const NOT_A_RECORDING =
	/karaoke|tutorial|lesson|unterricht|reaction|synthesia|how to play|play.?along|backing track|\d+ ?(hours?|stunden)|\bloop\b|ringtone|klingelton|slowed|reverb|nightcore|sped up|explained|analy[sz]|\bpiano (cover|solo)|\bguitar|\bgitarre|ukulele|8.?bit|\bfor kids\b|compilation|\bmix\b|\bfull (album|soundtrack|score)\b/;
/** Any number from a film, unless the piece itself is called that. */
const FROM_A_FILM = /\bost\b|soundtrack/;
const ENSEMBLE = /orchest|philharmon|symphon|sinfoni|ensemble|kammer|concert band|blasorchester|strings/;

const plain = (text: string) => searchText(text).replace(/[^a-z0-9]+/g, ' ').trim();
const words = (text: string) =>
	plain(text)
		.split(' ')
		.filter((word) => word && !FILLER.has(word))
		.map((word) => FORMS.find(([pattern]) => pattern.test(word))?.[1] ?? word);

/** Whether a text names one of these people, by surname or whole band name, in any spelling the archive knows. */
function names(text: string, people: string | undefined): boolean {
	const said = ` ${plain(text)} `;
	// "S.Jablonsky" as "S. Jablonsky", or the initial would count as part of the surname.
	return splitList(people?.replace(/\.(?=\p{L})/gu, '. ')).some((name) => {
		const known = knownByName(fullComposer(name) ?? name);
		return [name, ...(known ? [known.name, ...known.aliases] : [])].some((spelling) => {
			const whole = plain(spelling);
			const surname = plain(surnameOf(spelling));
			return (whole && said.includes(` ${whole} `)) || (surname.length > 2 && said.includes(` ${surname} `));
		});
	});
}

/** What to search for: the arranger too, since their version is the one on the stands. */
export function recordingQuery({ title, composer, arranger }: PieceToHear): string {
	const people = [splitList(composer).find((name) => plain(name)), splitList(arranger)[0]].filter(Boolean);
	return [title.trim(), ...(people.length ? people : ['orchestra'])].join(' ');
}

/** The best few hits, best first, without those that name neither the piece nor its people. */
export function rankRecordings(piece: PieceToHear, videos: Video[]): FoundRecording[] {
	const wanted = [...new Set(words(piece.title))];
	const wholeTitle = words(piece.title).join(' ');
	const vague = wanted.every((word) => VAGUE.has(word));
	return videos
		.filter(({ seconds }) => seconds >= SHORTEST && seconds <= LONGEST)
		.flatMap((video, i) => {
			const title = searchText(video.title);
			const saidWords = words(video.title);
			const said = new Set(saidWords);
			const share = wanted.length ? wanted.filter((word) => said.has(word)).length / wanted.length : 0;
			const about = `${video.title} ${video.channel}`;
			const composer = names(about, piece.composer);
			const arranger = names(about, piece.arranger);
			if (!composer && !arranger && !` ${saidWords.join(' ')} `.includes(` ${wholeTitle} `)) return [];
			const wrong = NOT_A_RECORDING.test(title) && !NOT_A_RECORDING.test(searchText(piece.title));
			const score = share * 4 + (composer ? 2 : 0) + (arranger ? 3 : 0) + (ENSEMBLE.test(searchText(about)) ? 1 : 0) - (wrong ? 6 : 0) - i * 0.1;
			const anyNumber = FROM_A_FILM.test(title) && !FROM_A_FILM.test(searchText(piece.title));
			const fits = share === 1 && !vague && !wrong && !anyNumber && (composer || arranger);
			return [{ score, found: { ...video, fits, lengthFits: arranger || !piece.arranger?.trim() } }];
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, MAX_SHOWN)
		.map(({ found }) => found);
}
