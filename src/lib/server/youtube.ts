import { rankRecordings, recordingQuery, type FoundRecording, type PieceToHear, type Video } from '#lib/music/recording-match.ts';
import { searchText } from '#lib/music/text.ts';
import { cached } from './cache.ts';
import { appEnv, isDemo, runInBackground } from './env.ts';

/**
 * YouTube, asked by the server: recordings of a piece, and a video's length as a suggestion for
 * its duration (#133). oEmbed doesn't give either, so this needs the YouTube Data API: a free API
 * key (YOUTUBE_API_KEY). Its quota is 10,000 lookups and 100 searches a day, so what a search
 * found is kept for a month. Without a key nothing of this is offered.
 */

const API = 'https://www.googleapis.com/youtube/v3';
const TIMEOUT_MS = 8000;
/** As long as YouTube's terms allow keeping what it answered. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const HITS = '8';

/** Today's searches are used up; they start again at midnight in California. */
export class YoutubeSpentError extends Error {
	constructor() {
		super('YouTube: no searches left today');
		this.name = 'YoutubeSpentError';
	}
}

type Json = Record<string, any>;
async function ask(path: 'search' | 'videos', params: Record<string, string>, fetchImpl: typeof fetch): Promise<Json> {
	const key = appEnv().YOUTUBE_API_KEY?.trim() ?? '';
	const response = await fetchImpl(`${API}/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (response.ok) return response.json();
	const reasons = JSON.stringify(await response.json().catch(() => null));
	if (response.status === 429 || (response.status === 403 && /quota|rateLimit/i.test(reasons))) throw new YoutubeSpentError();
	throw new Error(`YouTube answered ${response.status}`);
}

/** "PT8M30S", "PT1H2M", "P0D" → seconds; undefined for anything else. */
export function parseIsoDuration(text: string): number | undefined {
	const match = text.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
	if (!match) return undefined;
	const [, days, hours, minutes, seconds] = match.map((part) => Number(part ?? 0));
	return ((days * 24 + hours) * 60 + minutes) * 60 + seconds || undefined;
}

export function youtubeEnabled(): boolean {
	return isDemo() || !!appEnv().YOUTUBE_API_KEY?.trim();
}

/** Videos don't change length; a Worker instance keeps what it looked up. */
const lengths = new Map<string, number | null>();

export async function videoSeconds(id: string): Promise<number | undefined> {
	if (lengths.has(id)) return lengths.get(id) ?? undefined;
	let seconds: number | undefined;
	if (isDemo()) {
		// Invented, but the same for the same video: between 3 and 12 minutes.
		const hash = [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 100_000, 7);
		seconds = 180 + (hash % 540);
	} else {
		if (!youtubeEnabled()) return undefined;
		const body = await ask('videos', { part: 'contentDetails', id }, fetch);
		const duration = body.items?.[0]?.contentDetails?.duration;
		seconds = duration ? parseIsoDuration(duration) : undefined;
	}
	lengths.set(id, seconds ?? null);
	return seconds;
}

/** YouTube's hits for a search, with their names and lengths: one search and one lookup. */
export async function searchVideos(query: string, fetchImpl: typeof fetch = (input, init) => fetch(input, init)): Promise<Video[]> {
	const search = await ask('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict', maxResults: HITS, fields: 'items/id/videoId', q: query }, fetchImpl);
	const ids = ((search.items ?? []) as Json[]).map((item) => item.id?.videoId).filter((id): id is string => typeof id === 'string');
	if (!ids.length) return [];
	const found = await ask('videos', { part: 'snippet,contentDetails', id: ids.join(','), fields: 'items(id,snippet(title,channelTitle),contentDetails/duration)' }, fetchImpl);
	const videos = new Map(((found.items ?? []) as Json[]).map((item) => [item.id as string, item]));
	return ids.flatMap((id) => {
		const video = videos.get(id);
		const seconds = parseIsoDuration(video?.contentDetails?.duration ?? '');
		return seconds ? [{ id, title: String(video?.snippet?.title ?? ''), channel: String(video?.snippet?.channelTitle ?? ''), seconds }] : [];
	});
}

/** Two free films stand in for the recordings of any piece. */
const demoVideos = ({ title, composer }: PieceToHear): Video[] => [
	{ id: 'aqz-KE-bpKQ', title: [composer, title].filter(Boolean).join(': '), channel: 'Musterorchester', seconds: 225 },
	{ id: 'eRsGyueVLvQ', title: `${title} (live)`, channel: 'Beispielkanal', seconds: 248 }
];

/** The hits for a search, kept so that it is only asked once. */
async function searchOnce(query: string): Promise<Video[]> {
	const { value } = await cached<Video[]>({
		key: `youtube:v1:${searchText(query).replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 300)}`,
		maxAgeMs: MAX_AGE_MS,
		build: () => searchVideos(query),
		kv: appEnv().CACHE,
		waitUntil: runInBackground,
		timeoutMs: TIMEOUT_MS * 2
	});
	return value;
}

/**
 * Recordings of a piece, best first. When none of the archive's own arrangement turns up, the
 * piece is searched for without its arranger. `search` is there for tests.
 * Throws when YouTube can't be asked, YoutubeSpentError when not again today.
 */
export async function findRecordings(piece: PieceToHear, search: (query: string) => Promise<Video[]> = searchOnce): Promise<FoundRecording[]> {
	if (isDemo()) return rankRecordings(piece, demoVideos(piece));
	const hits = await search(recordingQuery(piece));
	const found = rankRecordings(piece, hits);
	if (!piece.arranger || found.some(({ fits }) => fits)) return found;
	try {
		const more = await search(recordingQuery({ ...piece, arranger: undefined }));
		const seen = new Set(hits.map(({ id }) => id));
		return rankRecordings(piece, [...hits, ...more.filter(({ id }) => !seen.has(id))]);
	} catch (cause) {
		if (!found.length) throw cause;
		return found;
	}
}
