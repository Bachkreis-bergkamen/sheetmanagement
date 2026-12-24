import { cleanText, type AlbumPhoto } from '#lib/album/album.ts';
import { albumStore } from './album.ts';
import { readState, recordIn, sortedByKey, writeState } from './app-state.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * Which photo of the album is at which place on the orchestra's website. The website names its
 * places in its outline (website-texts.ts); editors pick from the photos that are approved for
 * the website and say who took them. A photo taken off the website or deleted leaves its place
 * at once, and the website shows its own picture there again.
 */

/** Which part stays in view when the place crops the photo. */
export const FOCUS = ['center', 'top', 'bottom', 'left', 'right'] as const;
export type Focus = (typeof FOCUS)[number];

export interface PlacedPhoto {
	photo: string;
	/** What the photo shows, for those who can't see it. */
	de: string;
	en: string;
	focus: Focus;
}

const KEY = 'website-photos';
export const DESCRIPTION_MAX = 200;

const stored = () => readState(KEY, (value) => new Map(Object.entries(recordIn<PlacedPhoto>(value))));

/** The photos that may be on the website: approved for it, with their photographer. */
export async function publicPhotos(): Promise<(AlbumPhoto & { credit: string })[]> {
	const photos = (await (await albumStore())?.photos({ status: 'approved', public: true })) ?? [];
	return photos.filter((photo): photo is AlbumPhoto & { credit: string } => !!photo.credit);
}

/** The places with a photo that may still be shown, by place. */
export async function placedPhotos() {
	const places = await stored();
	if (!places.size) return {};
	const photos = new Map((await publicPhotos()).map((photo) => [photo.id, photo]));
	return Object.fromEntries(
		[...places].flatMap(([key, { photo: id, de, en, focus }]) => {
			const photo = photos.get(id);
			return photo ? [[key, { id, credit: photo.credit, width: photo.width, height: photo.height, de, en, focus }] as const] : [];
		})
	);
}

export type PhotoProblem = 'photoGone' | 'description';

export async function placePhoto(place: string, photo: string, words: { de: string; en: string }, focus: string): Promise<PhotoProblem | null> {
	const [de, en] = [words.de, words.en].map((text) => cleanText(text.replace(/\s+/g, ' '), DESCRIPTION_MAX));
	if (!de || !en) return 'description';
	if (!(await publicPhotos()).some((one) => one.id === photo)) return 'photoGone';
	return withSheetLock(async () => {
		const places = await stored();
		places.set(place, { photo, de, en, focus: FOCUS.find((one) => one === focus) ?? 'center' });
		await writeState(KEY, sortedByKey(places));
		return null;
	});
}

/** The website's own picture again. */
export const clearPlace = (place: string): Promise<void> =>
	withSheetLock(async () => {
		const places = await stored();
		if (places.delete(place)) await writeState(KEY, sortedByKey(places));
	});
