import { fail } from '@sveltejs/kit';
import { cleanText } from '#lib/album/album.ts';
import * as t from '#lib/i18n/texts.ts';
import { readState, recordIn, writeState } from './app-state.ts';
import { today } from './members.ts';
import { publicPhotos } from './website-photos.ts';

/**
 * The one thing the orchestra's club is collecting money for (bachkreis-seite #57), shown on the
 * website's page about it: what it is, the goal and how far it is. Someone enters the amount from
 * the bank statement; no money and no donor's name ever passes through the app.
 */

/** Bumped when a field changes meaning or goes away; new fields don't bump it. */
export const PROJECT_VERSION = 1;

const KEY = 'donation-project';
export const TITLE_MAX = 80;
export const TEXT_MAX = 1000;
const AMOUNT_MAX = 1_000_000;

export interface DonationProject {
	/** On the website. */
	shown: boolean;
	title: { de: string; en: string };
	text: { de: string; en: string };
	/** Whole euros. */
	goal: number;
	raised: number;
	/** The day someone last entered the amount: "2026-12-25". */
	asOf: string;
	/** A photo of the album that is approved for the website. */
	photo?: string;
}

const stored = () => readState(KEY, (value) => (recordIn<unknown>(value).title ? (value as DonationProject) : null));

/** For the editor's page; null until someone enters one. */
export const projectForEditor = () => stored();

/** What the website shows; null while there is none. A photo taken off the website is left out at once. */
export async function publicProject() {
	const project = await stored();
	if (!project?.shown) return null;
	const { title, text, goal, raised, asOf, photo: id } = project;
	const photo = id ? (await publicPhotos()).find((one) => one.id === id) : undefined;
	return { title, text, goal, raised, asOf, ...(photo ? { photo: { id: photo.id, width: photo.width, height: photo.height, credit: photo.credit, ...(photo.caption ? { caption: photo.caption } : {}) } } : {}) };
}

/** "1.500", "1500 €" and "1 500" are all 1500; null for what isn't a whole amount. */
export function euros(value: unknown): number | null {
	const digits = String(value ?? '').replace(/[\s€]|[.,'](?=\d{3}(\D|$))/g, '');
	return /^\d{1,7}$/.test(digits) && Number(digits) <= AMOUNT_MAX ? Number(digits) : null;
}

export async function saveProject(data: FormData) {
	const words = (name: string, max: number) => cleanText(data.get(name), max);
	const [titleDe, titleEn, textDe, textEn] = [words('titleDe', TITLE_MAX), words('titleEn', TITLE_MAX), words('textDe', TEXT_MAX), words('textEn', TEXT_MAX)];
	if (!titleDe || !titleEn || !textDe || !textEn) return fail(400, { projectError: t.website.project.words });
	const [goal, raised] = [euros(data.get('goal')), euros(data.get('raised') || '0')];
	if (!goal || raised === null) return fail(400, { projectError: t.website.project.amounts });
	const before = await stored();
	const photo = String(data.get('photo') ?? '');
	await writeState(KEY, {
		shown: data.get('shown') === 'on',
		title: { de: titleDe, en: titleEn },
		text: { de: textDe, en: textEn },
		goal,
		raised,
		asOf: before?.raised === raised ? before.asOf : today(),
		...(photo && (await publicPhotos()).some((one) => one.id === photo) ? { photo } : {})
	} satisfies DonationProject);
	return { projectSaved: true };
}
