import { findRecordings, NoSearchesLeftError } from '#lib/find-recordings.ts';
import * as t from '#lib/i18n/texts.ts';
import { formatDuration, parseDuration } from '#lib/repertoire/duration.ts';
import { parseRecordings, recordingsTotal, withLengths } from '#lib/repertoire/recordings.ts';
import { videoLength } from '#lib/video-length.ts';
import type { FoundRecording } from './recording-match.ts';
import { searchWorks, WikidataBusyError, type WorkCandidate } from './wikidata.ts';
import { bestOf, describeWork, sameComposer, sameTitle } from './work-lookup.ts';

/**
 * What "Vorschläge prüfen" shows for one piece: each source is asked only for what is missing,
 * and one that can't be reached leaves the others' suggestions standing.
 */

export type ReviewField = 'composer' | 'genre' | 'catalogue' | 'recording' | 'duration';

export interface ReviewPiece {
	id: string;
	title: string;
	composer?: string;
	catalogue?: string;
	genre?: string;
	arranger?: string;
	/** Its Hörbeispiele, when only the length is missing. */
	recording?: string;
	gaps: ReviewField[];
	known: { field: ReviewField; value: string; source: string }[];
}

export interface ReviewRow {
	field: ReviewField;
	value: string;
	source: string;
	/** Ticked until someone says otherwise. */
	sure: boolean;
}

export interface ReviewCard {
	rows: ReviewRow[];
	/** Works the title may mean, when none is clearly it. */
	works: WorkCandidate[];
	recordings: FoundRecording[];
	/** Sources that couldn't be asked, in words. */
	problems: string[];
	/** YouTube has no searches left today: this piece's recording has to wait. */
	waits: boolean;
}

interface Words {
	genres: string[];
	knownComposers: string[];
}

const LOOKED_UP: ReviewField[] = ['composer', 'genre', 'catalogue'];

export const isEmpty = (card: ReviewCard) => !card.rows.length && !card.works.length && !card.recordings.length;

/** The first ones win; the others fill in what is still missing. */
export const mergeRows = (own: ReviewRow[], more: ReviewRow[]) => [...own, ...more.filter((row) => !own.some(({ field }) => field === row.field))];

/** What Wikidata and IMSLP say about a work, for the piece's gaps. */
export async function rowsOfWork(piece: ReviewPiece, id: string, words: Words): Promise<{ rows: ReviewRow[]; fits: boolean }> {
	const { work, proposals } = await describeWork(id, { ...piece, ...words });
	const rows = bestOf(proposals).flatMap(({ field, value, source, sure }) => {
		const gap = piece.gaps.find((name) => name === field);
		// A recording is chosen from those YouTube finds, where it can be heard first.
		return gap && gap !== 'recording' ? [{ field: gap, value, source: gap === 'duration' ? `${t.suggest.sources[source]} · ${t.detailReview.original}` : t.suggest.sources[source], sure }] : [];
	});
	return { rows, fits: sameComposer(piece.composer, work) };
}

/** The length of the recordings a piece has already. Several may be versions of it, so their sum is only offered. */
async function lengthOfOwn(piece: ReviewPiece): Promise<ReviewRow[]> {
	const recordings = parseRecordings(piece.recording);
	const ids = [...new Set(recordings.flatMap(({ youtube, seconds }) => (youtube && !seconds ? [youtube] : [])))];
	const lengths = new Map<string, number>();
	for (const id of ids) {
		const seconds = parseDuration((await videoLength(id)) ?? '');
		if (seconds) lengths.set(id, seconds);
	}
	const total = recordingsTotal(withLengths(recordings, lengths));
	return total ? [{ field: 'duration', value: formatDuration(total), source: t.suggest.sources.recordings, sure: recordings.length === 1 }] : [];
}

export async function reviewCard(piece: ReviewPiece, words: Words): Promise<ReviewCard> {
	const card: ReviewCard = { rows: [], works: [], recordings: [], problems: [], waits: false };
	const own = piece.known.map(({ field, value, source }) => ({ field, value, source: t.composerTidy.sources[source], sure: true }));
	const missing = piece.gaps.filter((gap) => !own.some(({ field }) => field === gap));
	const lengthOnly = missing.includes('duration') && !missing.includes('recording') && !piece.recording;

	const works = async (): Promise<ReviewRow[]> => {
		if (!lengthOnly && !missing.some((gap) => LOOKED_UP.includes(gap))) return [];
		try {
			const found = await searchWorks(piece.title, piece.composer);
			const clear = sameTitle(piece.title, found);
			if (clear) {
				const { rows, fits } = await rowsOfWork(piece, clear.id, words);
				if (fits) return rows;
			}
			card.works = found.slice(0, 3);
		} catch (error) {
			card.problems.push(error instanceof WikidataBusyError ? t.suggest.busy : t.suggest.onlineFailed);
		}
		return [];
	};
	const recordings = async (): Promise<ReviewRow[]> => {
		try {
			if (missing.includes('recording')) card.recordings = await findRecordings(piece);
			else if (missing.includes('duration') && piece.recording) return await lengthOfOwn(piece);
		} catch (error) {
			if (error instanceof NoSearchesLeftError) card.waits = true;
			else card.problems.push(t.suggest.videoFailed);
		}
		return [];
	};
	const [looked, lengths] = await Promise.all([works(), recordings()]);
	card.rows = mergeRows(own, [...lengths, ...looked]);
	return card;
}
