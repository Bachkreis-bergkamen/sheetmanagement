import type { ImslpFacts } from './imslp.ts';
import { meansSame } from './composer-names.ts';
import { bare, searchText } from './text.ts';
import { composerAsUsual, suggestGenre, workDetails, type WorkCandidate, type WorkDetails } from './wikidata.ts';
import { formatDuration } from '#lib/repertoire/duration.ts';
import { joinList, splitList } from '#lib/repertoire/lists.ts';

/**
 * What Wikidata and IMSLP know about a work, as proposals for a piece's details. Shared by the
 * new piece (/stuecke/neu), the edit page's suggestions and "Vorschläge prüfen". The browser asks
 * Wikidata itself: a film's entry is more than a Worker's CPU time can read (#318). IMSLP doesn't
 * answer other sites' pages, so the app's server asks it (/api/werke).
 */

export type ProposalField = 'subtitle' | 'composer' | 'composerFull' | 'catalogue' | 'genre' | 'recording' | 'duration';

export interface Proposal {
	field: ProposalField;
	value: string;
	source: 'wikidata' | 'imslp' | 'youtube';
	/** False for what is often wrong for this orchestra: the original's length, when it plays an arrangement. */
	sure: boolean;
}

/** The piece as far as it is known, and the archive's own words to write proposals in. */
export interface PieceToDescribe {
	title: string;
	composer?: string;
	catalogue?: string;
	genre?: string;
	arranger?: string;
	genres: string[];
	knownComposers: string[];
}

/** A film's or a musical's length says nothing about its music's. */
const WHOLE_EVENING = /film|serie|spiel|musical|oper|ballett|movie|television|game|opera|ballet/i;

/** IMSLP's epochs in the words of the archive's genres. */
const EPOCHS: [RegExp, string][] = [
	[/baroque/i, 'Barock'],
	[/classical/i, 'Klassik'],
	[/romantic/i, 'Romantik'],
	[/20th century|modern/i, 'Moderne']
];

/** Proposals, the best of each field first; the caller leaves out what the piece has already. */
export function proposalsFrom(work: WorkDetails, imslp: ImslpFacts | null, piece: Pick<PieceToDescribe, 'genres' | 'knownComposers'>): Proposal[] {
	const list: Proposal[] = [];
	const add = (field: ProposalField, value: string | undefined, source: Proposal['source'], sure = true) => {
		if (value && !list.some((each) => each.field === field && each.value === value)) list.push({ field, value, source, sure });
	};
	add('subtitle', work.subtitle, 'wikidata');
	const usual = work.composers.map((composer) => composerAsUsual(composer, piece.knownComposers));
	// A work by several composers: all of them as one list first, then each one.
	add('composer', joinList(usual), 'wikidata');
	work.composers.forEach((composer, i) => {
		add('composer', usual[i], 'wikidata');
		add('composer', composer, 'wikidata');
	});
	// Wikidata names composers in full: what the GEMA list wants (#146).
	add('composerFull', joinList(work.composers), 'wikidata');
	add('catalogue', work.catalogue, 'wikidata');
	add('catalogue', imslp?.catalogue, 'imslp');
	add('genre', suggestGenre({ kinds: work.kinds, year: work.year }, piece.genres), 'wikidata');
	const epoch = EPOCHS.find(([pattern]) => pattern.test(imslp?.style ?? ''))?.[1];
	add('genre', piece.genres.find((genre) => bare(genre) === bare(epoch ?? '-')), 'imslp');
	if (work.youtube) add('recording', `https://www.youtube.com/watch?v=${work.youtube}`, 'wikidata');
	if (!work.kinds.some((kind) => WHOLE_EVENING.test(kind))) {
		if (work.duration) add('duration', formatDuration(work.duration), 'wikidata', false);
		if (imslp?.seconds) add('duration', formatDuration(imslp.seconds), 'imslp', false);
	}
	return list;
}

/** The first proposal of each field. */
export const bestOf = (proposals: Proposal[]): Proposal[] => proposals.filter((each, i) => proposals.findIndex(({ field }) => field === each.field) === i);

/** Letters and numbers only: "Ungarischer Tanz Nr. 5" isn't Nr. 6. */
const letters = (title: string) => searchText(title).replace(/[^a-z0-9]/g, '');

/** The one candidate that has exactly this title. With several, or none, a person has to say. */
export function sameTitle(title: string, candidates: WorkCandidate[]): WorkCandidate | undefined {
	const found = candidates.filter(({ label }) => letters(label) === letters(title) || letters(titleOf(label)) === letters(title));
	return found.length === 1 ? found[0] : undefined;
}

/** Whether a work found by its title can be the piece: its composer mustn't be someone else. */
export function sameComposer(composer: string | undefined, work: Pick<WorkDetails, 'composers'>): boolean {
	const names = splitList(composer);
	return !names.length || work.composers.some((full) => names.some((name) => meansSame(name, full)));
}

/** A work's name as a title: "Finlandia op. 26" → "Finlandia", since the number has its own field. */
export function titleOf(label: string): string {
	const title = label.replace(/[,\s]*\(?\b(?:op(?:us)?\.?\s*\d+|(?:BWV|KV|K\.|HWV|RV|D\.?|Hob\.)\s*[\dIVX])[^,()]*\)?\s*$/i, '').trim() || label;
	return title[0].toUpperCase() + title.slice(1);
}

async function askImslp(piece: PieceToDescribe): Promise<ImslpFacts | null> {
	const asked = { titel: piece.title, komponist: piece.composer, werkverzeichnis: piece.catalogue, genre: piece.genre, arrangeur: piece.arranger };
	const params = Object.entries(asked).filter((entry): entry is [string, string] => !!entry[1]?.trim());
	const response = await fetch(`/api/werke?${new URLSearchParams(params)}`);
	return response.ok ? ((await response.json()) as ImslpFacts | null) : null;
}

/** Works looked up in this tab: going back and forth between them doesn't ask Wikidata again. */
const known = new Map<string, Promise<WorkDetails>>();
function detailsOf(id: string): Promise<WorkDetails> {
	let details = known.get(id);
	if (!details) {
		known.set(id, (details = workDetails(id)));
		// A failed lookup may work next time.
		details.catch(() => known.delete(id));
	}
	return details;
}

/** Everything both sources say about a work. IMSLP only adds to it: without an answer from there, Wikidata's proposals stand. */
export async function describeWork(id: string, piece: PieceToDescribe): Promise<{ work: WorkDetails; proposals: Proposal[] }> {
	const work = await detailsOf(id);
	const genre = piece.genre || suggestGenre({ kinds: work.kinds, year: work.year }, piece.genres);
	const imslp = await askImslp({ ...piece, genre, composer: work.composers[0] ?? piece.composer, catalogue: piece.catalogue || work.catalogue }).catch(() => null);
	return { work, proposals: proposalsFrom(work, imslp, piece) };
}
