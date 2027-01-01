import { readState, recordIn, sortedByKey, writeState } from './app-state.ts';
import { withSheetLock } from './sheet-lock.ts';
import { placedPhotos } from './website-photos.ts';

/**
 * The texts of the orchestra's own website, edited here by people who never see its code. The
 * website stays the owner of its pages: it tells the app which texts it has (the outline, with
 * the words it was built with), and reads back what editors changed. A change is live as soon as
 * the website asks again; the version before it is kept, so a mistake can be undone.
 */

/** Bumped when a field changes meaning or goes away; new fields don't bump it. */
const TEXTS_VERSION = 1;

const LANGS = ['de', 'en'] as const;
export type TextLang = (typeof LANGS)[number];
type Words = Record<TextLang, string>;

export interface OutlineText {
	/** Stable on the website's side, e.g. "orchester.pathLead". */
	key: string;
	/** The words the website was built with. */
	de: string;
	en: string;
}

/** A place for a photo on a page. */
export interface OutlinePhoto {
	/** Stable on the website's side, e.g. "start.band". */
	key: string;
	/** What belongs there. */
	label: string;
}

export interface OutlinePage {
	id: string;
	title: string;
	texts: OutlineText[];
	/** Left out by a website that doesn't take photos from here. */
	photos?: OutlinePhoto[];
}

export interface Outline {
	/** The website's own mark for this state of its texts; it sends the outline again when it differs. */
	revision: string;
	/** The website's own address, for the live editor. */
	url?: string;
	/** Set once everyone may open the website: where its concerts are, e.g. "/konzerte/". Until then the app doesn't link to it. */
	concerts?: string;
	/**
	 * Where the website shows a concert's programme for the phone, with {slug} for the concert's. Only
	 * sent once anyone can open the website: the Programmheft prints a code to it.
	 */
	programme?: string;
	pages: OutlinePage[];
}

/** What an editor changed; a language left out shows the website's own words. */
interface Edit {
	de?: string;
	en?: string;
	/** What was shown before the last save. */
	before: Words;
	/** ISO time of the last save. */
	at: string;
	/** The one language the last save changed: the other one may need the same change. */
	only?: TextLang;
}

const OUTLINE_KEY = 'website-outline';
const EDITS_KEY = 'website-texts';
export const TEXT_MAX = 3000;
/** Far above a small website's texts, far below what a D1 row holds. */
export const OUTLINE_MAX = 400_000;

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

/** An address the live editor may open: https, or a website on this computer. */
const isSiteUrl = (url: string) => URL.canParse(url) && (new URL(url).protocol === 'https:' || new URL(url).hostname === 'localhost');

/** The outline as the website sends it, or null when it isn't one. */
export function readOutline(value: unknown): Outline | null {
	const { revision, url, concerts, programme, pages } = recordIn<unknown>(value);
	if (!isText(revision, 100) || !revision || !Array.isArray(pages) || !pages.length) return null;
	const seen = new Set<string>();
	const placesSeen = new Set<string>();
	const read: OutlinePage[] = [];
	for (const page of pages) {
		const { id, title, texts, photos = [] } = recordIn<unknown>(page);
		if (!isText(id, 100) || !isText(title, 200) || !Array.isArray(texts) || !Array.isArray(photos)) return null;
		const own: OutlineText[] = [];
		for (const text of texts) {
			const { key, de, en } = recordIn<unknown>(text);
			if (!isText(key, 200) || !key || seen.has(key) || !isText(de, TEXT_MAX) || !isText(en, TEXT_MAX)) return null;
			seen.add(key);
			own.push({ key, de, en });
		}
		const places: OutlinePhoto[] = [];
		for (const photo of photos) {
			const { key, label } = recordIn<unknown>(photo);
			if (!isText(key, 200) || !key || placesSeen.has(key) || !isText(label, 300)) return null;
			placesSeen.add(key);
			places.push({ key, label });
		}
		read.push({ id, title, texts: own, photos: places });
	}
	return { revision, ...(isText(url, 200) && isSiteUrl(url) ? { url } : {}), ...(isText(concerts, 100) && /^\/[\w/-]*$/.test(concerts) && !concerts.startsWith('//') ? { concerts } : {}), ...(isText(programme, 200) && programme.includes('{slug}') && isSiteUrl(programme) ? { programme } : {}), pages: read };
}

const storedOutline = () => readState(OUTLINE_KEY, readOutline);
const storedEdits = () => readState(EDITS_KEY, (value) => new Map(Object.entries(recordIn<Edit>(value))));

export async function saveOutline(outline: Outline): Promise<void> {
	const { url, concerts } = outline;
	// First, so the outline's revision only counts as known once both are kept.
	await writeState(OPEN_KEY, url && concerts ? { url, concerts } : null);
	await writeState(OUTLINE_KEY, outline);
	open = undefined;
}

/** The website's address for members to follow, apart from the outline, which is long and read on few pages. */
const OPEN_KEY = 'website-open';
const OPEN_FOR_MS = 5 * 60_000;
interface OpenWebsite {
	url: string;
	/** Before a concert's slug. */
	concerts: string;
}
let open: { at: number; value: OpenWebsite | null } | undefined;

/**
 * The orchestra's website once everyone may open it, else null; the website says so itself with its
 * outline (#631). Asked on every page, so each Worker remembers the answer for a few minutes. Only the
 * answer, never the read under way: one begun by a request that ended first never settles, and
 * every page of that Worker failed with a 500 until it was forgotten.
 */
export async function openWebsite(now = Date.now()): Promise<OpenWebsite | null> {
	if (open && now - open.at <= OPEN_FOR_MS) return open.value;
	try {
		const value = await readState(OPEN_KEY, (kept) => {
			const { url, concerts } = recordIn<unknown>(kept);
			return typeof url === 'string' && typeof concerts === 'string' ? { url, concerts } : null;
		});
		open = { at: now, value };
		return value;
	} catch {
		return null;
	}
}

/** A published concert's page on the website, or null while the website isn't open to everyone. */
export async function concertOnWebsite(slug: string | undefined): Promise<string | null> {
	const website = slug ? await openWebsite() : null;
	return website && new URL(`${website.concerts}${encodeURIComponent(slug!)}`, website.url).href;
}

/** What the website reads: which outline the app has, the changed texts only, and the photos put in its places. */
export async function websiteTexts() {
	const [outline, edits, photos] = await Promise.all([storedOutline(), storedEdits(), placedPhotos()]);
	const texts = [...edits].flatMap(([key, { de, en }]) => (de || en ? [[key, { ...(de ? { de } : {}), ...(en ? { en } : {}) }] as const] : []));
	return { version: TEXTS_VERSION, outline: outline?.revision ?? null, texts: Object.fromEntries(texts), photos };
}

export interface EditorText extends OutlineText {
	/** What the website shows now. */
	now: Words;
	changed: boolean;
	/** ISO time of the last save, when there was one. */
	at?: string;
	/** There is a different version before this one to go back to. */
	canUndo: boolean;
	/** The language that was left as it was when the other one last changed. */
	check?: TextLang;
}

const shownBy = (text: OutlineText, edit: Edit | undefined): Words => ({ de: edit?.de ?? text.de, en: edit?.en ?? text.en });
const same = (a: Words, b: Words) => a.de === b.de && a.en === b.en;

/** Where the website is, for the live editor; null until it has said so. */
export const websiteUrl = async () => (await storedOutline())?.url ?? null;

/** What a visitor opens first, for the regular check that it answers (#633); empty until the website has said where it is. */
export async function watchedPages(): Promise<string[]> {
	const outline = await storedOutline();
	if (!outline?.url) return [];
	const { url, concerts } = outline;
	return [new URL('/', url).href, ...(concerts ? [new URL(concerts, url).href] : [])];
}

/** A published concert's programme on the website, for a code on paper; null while guests can't open it. */
export async function programmeUrl(slug: string): Promise<string | null> {
	return (await storedOutline())?.programme?.replace('{slug}', encodeURIComponent(slug)) ?? null;
}

/** The website's pages for the editor; null until the website has sent its outline. */
export async function editorPages(): Promise<{ id: string; title: string; texts: EditorText[]; photos: OutlinePhoto[] }[] | null> {
	const [outline, edits] = await Promise.all([storedOutline(), storedEdits()]);
	if (!outline) return null;
	return outline.pages.map((page) => ({
		...page,
		photos: page.photos ?? [],
		texts: page.texts.map((text) => {
			const edit = edits.get(text.key);
			const now = shownBy(text, edit);
			return {
				...text,
				now,
				changed: !same(now, text),
				...(edit ? { at: edit.at } : {}),
				canUndo: !!edit && !same(edit.before, now),
				...(edit?.only ? { check: edit.only === 'de' ? ('en' as const) : ('de' as const) } : {})
			};
		})
	}));
}

export type TextProblem = 'gone' | 'empty' | 'tooLong';

/** One paragraph: the website sets each text as one, so line breaks become spaces. */
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Changes one text under the lock, so two editors at once keep both their changes. */
function change(key: string, next: (text: OutlineText, now: Words, edit: Edit | undefined) => Words | null): Promise<TextProblem | null> {
	return withSheetLock(async () => {
		const [outline, edits] = await Promise.all([storedOutline(), storedEdits()]);
		const text = outline?.pages.flatMap((page) => page.texts).find((one) => one.key === key);
		if (!text) return 'gone';
		const edit = edits.get(key);
		const now = shownBy(text, edit);
		const words = next(text, now, edit);
		if (!words || same(words, now)) return null;
		const changed = LANGS.filter((lang) => words[lang] !== now[lang]);
		edits.set(key, {
			// The website's own words aren't stored, so a later correction there still shows.
			...(words.de !== text.de ? { de: words.de } : {}),
			...(words.en !== text.en ? { en: words.en } : {}),
			before: now,
			at: new Date().toISOString(),
			...(changed.length === 1 && !same(words, text) ? { only: changed[0] } : {})
		});
		await writeState(EDITS_KEY, sortedByKey(edits));
		return null;
	});
}

const cleaned = (de: string, en: string): Words => ({ de: oneLine(de), en: oneLine(en) });

function problemWith({ de, en }: Words): TextProblem | null {
	if (!de || !en) return 'empty';
	return de.length > TEXT_MAX || en.length > TEXT_MAX ? 'tooLong' : null;
}

export async function saveText(key: string, de: string, en: string): Promise<TextProblem | null> {
	const words = cleaned(de, en);
	return problemWith(words) ?? change(key, () => words);
}

/** Saves several texts, or none when one of them can't be: what is wrong, and with which. */
export async function saveTexts(changes: { key: string; de: string; en: string }[]): Promise<{ key: string; problem: TextProblem } | null> {
	const known = new Set((await editorPages())?.flatMap((page) => page.texts.map((text) => text.key)));
	for (const { key, de, en } of changes) {
		const problem = known.has(key) ? problemWith(cleaned(de, en)) : 'gone';
		if (problem) return { key, problem };
	}
	for (const { key, de, en } of changes) {
		const problem = await saveText(key, de, en);
		if (problem) return { key, problem };
	}
	return null;
}

/** The live editor's changes as its form sends them; null when they aren't any. */
export function readChanges(json: unknown): { key: string; de: string; en: string }[] | null {
	let list: unknown;
	try {
		list = JSON.parse(String(json));
	} catch {
		return null;
	}
	if (!Array.isArray(list) || !list.length || list.length > 500) return null;
	const read = list.map((change) => recordIn<unknown>(change));
	return read.every(({ key, de, en }) => [key, de, en].every((value) => typeof value === 'string')) ? (read as { key: string; de: string; en: string }[]) : null;
}

/** Back to what was shown before the last save; doing it twice brings the change back. */
export const undoText = (key: string) => change(key, (_text, _now, edit) => edit?.before ?? null);

/** Back to the words the website was built with. */
export const resetText = (key: string) => change(key, ({ de, en }) => ({ de, en }));
