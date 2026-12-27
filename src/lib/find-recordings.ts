import type { FoundRecording, PieceToHear } from '#lib/music/recording-match.ts';
import { recordingsText } from '#lib/repertoire/recordings.ts';
import { watchUrl } from '#lib/album/album.ts';

/** Recordings of a piece on YouTube, asked from the app's server (/api/aufnahmen). */

/** The server has no searches left today: asking for the next piece is no use either. */
export class NoSearchesLeftError extends Error {
	constructor() {
		super('No searches left today');
		this.name = 'NoSearchesLeftError';
	}
}

const known = new Map<string, Promise<FoundRecording[]>>();
let spent = false;

async function ask(params: URLSearchParams): Promise<FoundRecording[]> {
	const response = await fetch(`/api/aufnahmen?${params}`);
	if (response.status === 429) {
		spent = true;
		throw new NoSearchesLeftError();
	}
	// Without a key for YouTube there is nothing to offer.
	if (response.status === 404) return [];
	if (!response.ok) throw new Error(String(response.status));
	return response.json();
}

/** Best first. The same piece isn't searched twice in this tab: a search is what YouTube counts. */
export function findRecordings({ title, composer, arranger }: PieceToHear): Promise<FoundRecording[]> {
	const params = new URLSearchParams(
		Object.entries({ titel: title, komponist: composer, arrangeur: arranger }).flatMap(([name, value]) => (value?.trim() ? [[name, value.trim()]] : []))
	);
	const key = params.toString();
	let found = known.get(key);
	if (!found) {
		if (spent) return Promise.reject(new NoSearchesLeftError());
		known.set(key, (found = ask(params)));
		// A failed search may work next time.
		found.catch(() => known.delete(key));
	}
	return found;
}

/** As "Hörbeispiel" keeps it: the link and its length. */
export const recordingCell = ({ id, seconds }: Pick<FoundRecording, 'id' | 'seconds'>) => recordingsText([{ url: watchUrl(id), seconds }]);
