import { albumKey, parseAlbumKey, type AlbumPhoto } from '#lib/album/album.ts';
import type { Trip } from '#lib/trips/trips.ts';
import { albumStore, albumViewer } from './album.ts';
import { allPictures, pictureSrc } from './trip-picture.ts';

/**
 * A trip's own photos, from its album (#66): they come before any sight, since they are what one
 * remembers. Only approved ones, and only for those who may open the album; everyone else gets
 * the sights from Wikimedia Commons.
 */

/** A picture of a trip, ours or a sight, as the pages show it. */
export interface ShownPicture {
	/** What the organisers choose it by: "foto:<id>", or the file's page on Commons. */
	id: string;
	src: string;
	small: string;
	/** What it shows: the photo's caption, the sight's name. */
	title: string;
	tall: boolean;
	/** Sights only: whose place it is, and what the licence asks to say. */
	place?: string;
	page?: string;
	artist?: string;
	license?: string;
	/** Our own only: who took it. */
	credit?: string;
}

/** Wide ones first: they fill a header without losing heads. */
const wideFirst = (photos: AlbumPhoto[]) => [...photos.filter((photo) => photo.width >= photo.height), ...photos.filter((photo) => photo.width < photo.height)];

/** The approved photos by trip: of one trip, or of all; none for those who may not open the album. */
export async function tripPhotos(locals: App.Locals, tripId?: string): Promise<Map<string, AlbumPhoto[]>> {
	const byTrip = new Map<string, AlbumPhoto[]>();
	try {
		const store = (await albumViewer(locals)) ? await albumStore() : null;
		for (const photo of (await store?.photos({ status: 'approved', ...(tripId ? { album: albumKey('fahrt', tripId) } : {}) })) ?? []) {
			const album = parseAlbumKey(photo.album);
			if (album?.type === 'fahrt') byTrip.set(album.id, [...(byTrip.get(album.id) ?? []), photo]);
		}
	} catch (cause) {
		console.error('Reading the photos of the trips failed:', cause);
	}
	for (const [id, photos] of byTrip) byTrip.set(id, wideFirst(photos));
	return byTrip;
}

/**
 * All pictures of a trip in the order they show: the organisers' choice, our own photos, then the
 * sights, the one it opens with (see openers) before the others.
 */
export function tripPictures(trip: Trip, photos: AlbumPhoto[] = [], opener?: string): ShownPicture[] {
	if (trip.noPicture) return [];
	const own = photos.map((photo) => ({
		id: `foto:${photo.id}`,
		src: `/api/fotos/${photo.id}/gross`,
		small: `/api/fotos/${photo.id}/klein`,
		title: photo.caption ?? '',
		tall: photo.height > photo.width,
		...(photo.credit ? { credit: photo.credit } : {})
	}));
	const sights = allPictures(trip).map(({ place, picture }) => ({
		id: picture.page,
		src: pictureSrc(trip.id, picture),
		small: `${pictureSrc(trip.id, picture)}&klein`,
		title: picture.title,
		tall: !!picture.tall,
		place,
		page: picture.page,
		artist: picture.artist,
		license: picture.license
	}));
	const all: ShownPicture[] = [...own, ...sights.filter((one) => one.id === opener), ...sights.filter((one) => one.id !== opener)];
	return [...all.filter((one) => one.id === trip.cover), ...all.filter((one) => one.id !== trip.cover)];
}

/** At most so many of our own in the header's turn; the album has the rest. */
const OWN_IN_TURN = 6;
const IN_TURN = 10;

/** The pictures the trip's header turns through. */
export function turnOf(pictures: ShownPicture[]): ShownPicture[] {
	const own = pictures.filter((one) => !one.page).slice(0, OWN_IN_TURN);
	return pictures.filter((one) => one.page || own.includes(one)).slice(0, IN_TURN);
}

/** The flags of the countries a trip goes to, each once, in the order of its places. */
export function flagsOf(trip: Pick<Trip, 'stops' | 'places' | 'flags'>): { code: string; name: string; src: string }[] {
	const flags = new Map<string, { code: string; name: string; src: string }>();
	for (const { place } of trip.stops) {
		const { countryCode: code, country } = trip.places?.[place] ?? {};
		const src = code && trip.flags?.[code];
		if (code && src) flags.set(code, { code, name: country ?? code, src });
	}
	return [...flags.values()];
}
