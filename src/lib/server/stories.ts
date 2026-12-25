import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { cleanText, FIRST_YEAR, imageType, PHOTO_MAX_BYTES, THUMB_MAX_BYTES } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';
import { albumStore, photoFiles, storageUse } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { recordIn } from './app-state.ts';
import { getStore } from './db/index.ts';
import type { D1 } from './db/sql.ts';
import { features, isDemo } from './env.ts';
import { today } from './members.ts';
import { notSaved } from './not-saved.ts';
import { perDatabase } from './polls-store.ts';
import { MemoryStoryStore, SqlStoryStore, type Story, type StoryStore, type StoryWords } from './stories-store.ts';

/**
 * "Weißt du noch?" (bachkreis-seite #55): former members and guests tell the orchestra's website
 * what they remember, with a year and maybe a picture. It waits here until someone who approves
 * photos has read it; then the website shows it at its year.
 */

export const TEXT_MIN = 20;
export const TEXT_MAX = 2000;
const NAME_MAX = 100;

let demo: { store: MemoryStoryStore; files: MemoryPhotoFiles } | null = null;
const sql = perDatabase((db) => new SqlStoryStore(db));

export async function storyStore(): Promise<StoryStore | null> {
	if (!features().album) return null;
	if (isDemo()) return (demo ??= await demoStories()).store;
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

/** Where the pictures lie; null without R2, then stories come without. */
export const storyFiles = async (): Promise<PhotoFiles | null> => (isDemo() ? (demo ??= await demoStories()).files : photoFiles());

export function resetDemoStories() {
	demo = null;
}

async function demoStories() {
	const store = new MemoryStoryStore();
	await store.add({ id: 'demo-bus', year: 1987, text: 'Auf der Rückfahrt blieb der Bus mitten in der Nacht liegen. Bis der Ersatz kam, haben wir auf dem Rastplatz das halbe Programm noch einmal gespielt.', name: 'Uwe, damals Horn', photo: null, sentAt: '2026-12-20T18:00:00.000Z' });
	await store.add({ id: 'demo-ton', year: 1974, text: 'Mein erstes Konzert: Ich habe vor Aufregung eine ganze Zeile zu früh angefangen, und keiner hat es gemerkt.', name: '', photo: null, sentAt: '2026-12-01T18:00:00.000Z' });
	const [first] = await store.list();
	await store.approve(first.id, first, '2026-12-02T18:00:00.000Z');
	return { store, files: new MemoryPhotoFiles() };
}

export type StoryProblem = 'year' | 'text' | 'photo' | 'consent' | 'rate' | 'unavailable';
export type StoryResult = { ok: true } | { ok: false; status: number; problem: StoryProblem };
const refused = (status: number, problem: StoryProblem): StoryResult => ({ ok: false, status, problem });

/** Stories per visitor and in all, per hour. */
const PER_HOUR = { visitor: 5, all: 30 };

/** Year, text and name of a story, or what's wrong with them. */
function readWords({ year, text, name }: Record<string, unknown>): StoryWords | 'year' | 'text' {
	const inYear = Number(year);
	if (!Number.isInteger(inYear) || inYear < FIRST_YEAR || inYear > Number(today().slice(0, 4))) return 'year';
	const words = cleanText(text, TEXT_MAX);
	if (!words || words.length < TEXT_MIN) return 'text';
	return { year: inYear, text: words, name: typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX) : '' };
}

interface SentPhoto {
	full: Uint8Array;
	thumb: Uint8Array;
	fullType: string;
	thumbType: string;
	width: number;
	height: number;
}

function bytesOf(value: unknown, max: number): { bytes: Uint8Array; type: string } | null {
	if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4) return null;
	try {
		const binary = atob(value);
		// A plain loop: Uint8Array.from with a function takes many times the CPU time for a picture.
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		const type = imageType(bytes);
		return type ? { bytes, type } : null;
	} catch {
		return null;
	}
}

/** The picture as the website made it smaller in the browser, in base64; checked by its bytes. */
function readPhoto(value: unknown): SentPhoto | null {
	const { full, thumb, width, height } = recordIn<unknown>(value);
	const [large, small] = [bytesOf(full, PHOTO_MAX_BYTES), bytesOf(thumb, THUMB_MAX_BYTES)];
	const size = (edge: unknown): edge is number => Number.isInteger(edge) && (edge as number) > 0 && (edge as number) <= 10_000;
	return large && small && size(width) && size(height) ? { full: large.bytes, fullType: large.type, thumb: small.bytes, thumbType: small.type, width, height } : null;
}

/** A story from the website's form. With a picture, `consent` says that it may be shown and that the people in it agree. */
export async function sendStory(body: Record<string, unknown>, caller: string): Promise<StoryResult> {
	const store = await storyStore();
	if (!store) return refused(503, 'unavailable');
	const words = readWords(body);
	if (typeof words === 'string') return refused(400, words);
	const photo = body.photo === undefined ? undefined : readPhoto(body.photo);
	if (photo === null) return refused(400, 'photo');
	if (photo && body.consent !== true) return refused(400, 'consent');

	const limits = getStore();
	if ((await limits.hit(`story:ip:${caller}`, 60)) > PER_HOUR.visitor || (await limits.hit('story:all', 60)) > PER_HOUR.all) return refused(429, 'rate');

	const story = { ...words, id: crypto.randomUUID(), sentAt: new Date().toISOString() };
	const files = photo ? await storyFiles() : null;
	if (photo) {
		const album = await albumStore();
		const bytes = photo.full.length + photo.thumb.length;
		const use = album && (await storageUse(album));
		if (!files || !use || use.stored + bytes > use.budget) return refused(503, 'unavailable');
		// The picture first: no story whose picture is missing.
		await files.put(story.id, 'full', photo.full, photo.fullType);
		await files.put(story.id, 'thumb', photo.thumb, photo.thumbType);
		if (await store.add({ ...story, photo: { width: photo.width, height: photo.height, bytes } })) return { ok: true };
		await files.remove(story.id);
		return refused(503, 'unavailable');
	}
	return (await store.add({ ...story, photo: null })) ? { ok: true } : refused(503, 'unavailable');
}

/** For "Zu erledigen"; 0 when they can't be read. */
export async function waitingStories(): Promise<number> {
	try {
		return (await (await storyStore())?.waitingCount()) ?? 0;
	} catch (cause) {
		console.error('Counting the stories waiting for approval failed:', cause);
		return 0;
	}
}

/** What the website shows: approved stories by year. Null while the album is off. */
export async function publicStories(): Promise<Story[] | null> {
	return (await (await storyStore())?.list('approved')) ?? null;
}

export async function storiesPage() {
	const all = (await (await storyStore())?.list()) ?? [];
	const shown = ({ approvedAt, photo, ...story }: Story) => ({ ...story, photo: !!photo });
	return {
		years: { from: FIRST_YEAR, to: Number(today().slice(0, 4)) },
		length: { min: TEXT_MIN, max: TEXT_MAX, name: NAME_MAX },
		waiting: all.filter((story) => !story.approvedAt).map(shown),
		shown: all.filter((story) => story.approvedAt).map(shown)
	};
}

async function change<T extends object>(request: Request, work: (story: Story, store: StoryStore, data: FormData) => Promise<T>) {
	const data = await request.formData();
	try {
		const store = await storyStore();
		const story = await store?.get(String(data.get('id') ?? ''));
		if (!store || !story) return fail(404, { message: t.stories.gone });
		return await work(story, store, data);
	} catch (cause) {
		const { status, message } = notSaved('Changing a story', cause, t.stories.failed);
		return fail(status, { message });
	}
}

/** Puts a story on the website, with what was corrected; also saves one that already is there. */
export const approveStory = (request: Request) =>
	change(request, async (story, store, data) => {
		const words = readWords(Object.fromEntries(data));
		if (words === 'year') return fail(400, { id: story.id, message: t.stories.problems.year(FIRST_YEAR, Number(today().slice(0, 4))) });
		if (words === 'text') return fail(400, { id: story.id, message: t.stories.problems.text(TEXT_MIN, TEXT_MAX) });
		if (story.photo && data.has('dropPhoto')) {
			// First, so it can't be seen for a moment.
			await store.dropPhoto(story.id);
			await (await storyFiles())?.remove(story.id);
		}
		await store.approve(story.id, words, new Date().toISOString());
		return { saved: true };
	});

/** The picture goes first: should that fail, the story is still listed and can be deleted again. */
export const removeStory = (request: Request) =>
	change(request, async (story, store) => {
		if (story.photo) await (await storyFiles())?.remove(story.id);
		await store.remove(story.id);
		return { removed: true };
	});
