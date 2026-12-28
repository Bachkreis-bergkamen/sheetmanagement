import type { Trip, TripPlace } from '#lib/trips/trips.ts';
import { config } from '#lib/config/index.ts';
import { capitalOf, findPictures, pictureQueries, shownPictures } from './trip-picture.ts';
import type { Lookups, TripStore } from './trips-store.ts';

/**
 * Where a trip goes (#334): each place as written ("Jugendherberge Haltern am See") looked up once
 * in OpenStreetMap (Nominatim), for its address, country and coordinates; the country's flag; and
 * from the coordinates pictures of the sights nearby (trip-picture.ts). Only the place names leave
 * the app, never anything about members; what's found is kept with the trip.
 */

const USER_AGENT = 'sheetmanagement-trips/1.0 (https://github.com/Bachkreis-bergkamen/sheetmanagement)';
/** Nominatim's usage policy: at most one request a second. */
const PAUSE_MS = 1100;
/** Places, and pictures, looked up per page view; the rest on the next one. */
const PER_RUN = 4;
const PICTURES_PER_RUN = 3;
/** OpenStreetMap's kinds of place too large to have their sights around their middle. */
const AREAS = new Set(['country', 'state', 'region', 'province', 'county']);

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

interface NominatimHit {
	lat: string;
	lon: string;
	address?: Record<string, string>;
	addresstype?: string;
	extratags?: { wikidata?: string } | null;
}

/** "Stockwieser Damm 255, 45721 Haltern am See": street, then postcode and town, as far as known. */
export function addressOf(address: Record<string, string> = {}): string | undefined {
	const street = [address.road ?? address.pedestrian ?? address.square, address.house_number].filter(Boolean).join(' ');
	const town = address.city ?? address.town ?? address.village ?? address.municipality ?? address.hamlet;
	const line = [street, [address.postcode, town].filter(Boolean).join(' ')].filter(Boolean).join(', ');
	return line || undefined;
}

/** One place in OpenStreetMap; null when it isn't found or the service doesn't answer. */
export async function geocode(query: string, fetcher: Fetcher = fetch): Promise<TripPlace | null> {
	const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', extratags: '1', limit: '1', 'accept-language': config.locale.slice(0, 2) || 'de' })}`;
	const response = await fetcher(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
	if (!response.ok) return null;
	const [hit] = (await response.json()) as NominatimHit[];
	const lat = Number(hit?.lat);
	const lon = Number(hit?.lon);
	if (!hit || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
	const a = hit.address ?? {};
	const address = addressOf(a);
	const area = AREAS.has(hit.addresstype ?? '') && hit.extratags?.wikidata;
	const sightsAt = area ? await capitalOf(area, fetcher) : null;
	return {
		lat,
		lon,
		...(address ? { address } : {}),
		...(a.state ? { region: a.state } : {}),
		...(a.country ? { country: a.country } : {}),
		...(/^[a-z]{2}$/i.test(a.country_code ?? '') ? { countryCode: a.country_code.toUpperCase() } : {}),
		...(sightsAt ? { sightsAt } : {})
	};
}

/** A country's flag as a small PNG data URL, so pages show it without asking anyone else. */
export async function flagOf(code: string, fetcher: Fetcher = fetch): Promise<string | null> {
	if (!/^[A-Z]{2}$/.test(code)) return null;
	const response = await fetcher(`https://flagcdn.com/w80/${code.toLowerCase()}.png`, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(5000) });
	if (!response.ok || response.headers.get('content-type') !== 'image/png') return null;
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (!bytes.length || bytes.length > 20_000) return null;
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return `data:image/png;base64,${btoa(binary)}`;
}

/** The places to look up: the stops, and what the picture is searched for, each once. */
export const placesOf = (trip: Pick<Trip, 'stops' | 'pictureSearch' | 'noPicture'>) => [...new Set([...trip.stops.map((stop) => stop.place), ...pictureQueries(trip)].filter(Boolean))];

/**
 * Looks up what's missing for the trip: places not yet known (a few per run, a second apart),
 * their flags, and the sights of each place not yet pictured. A sight that another trip already
 * opens with goes to the end, so two trips to the same town start with different pictures. Never
 * fails the page: without the services the trip just has no address, flag or picture.
 */
export async function ensureLookups(store: TripStore, trip: Trip, { fetcher = fetch, pause = (ms: number) => new Promise((done) => setTimeout(done, ms)) }: { fetcher?: Fetcher; pause?: (ms: number) => Promise<unknown> } = {}): Promise<Trip> {
	const places = { ...trip.places };
	const flags = { ...trip.flags };
	const sights = { ...trip.sights };
	const found: Lookups = {};
	try {
		// Unknown ones, and those from before a country's sights were looked for in its capital: a town has an address, a country hasn't.
		const unplaced = (place: string) => !(place in places) || (pictureQueries(trip).includes(place) && !(place in sights) && places[place] && !places[place].address && !places[place].sightsAt);
		const missing = placesOf(trip).filter(unplaced).slice(0, PER_RUN);
		for (const [i, place] of missing.entries()) {
			if (i) await pause(PAUSE_MS);
			places[place] = (await geocode(place, fetcher)) ?? places[place] ?? null;
		}
		if (missing.length) found.places = places;

		const countries = [...new Set(Object.values(places).flatMap((place) => (place?.countryCode ? [place.countryCode] : [])))].filter((code) => !(code in flags));
		for (const code of countries) {
			const flag = await flagOf(code, fetcher);
			if (flag) flags[code] = flag;
		}
		if (countries.length) found.flags = flags;

		// Its sights wait until a place is known.
		const unpictured = pictureQueries(trip)
			.filter((query) => !(query in sights) && query in places)
			.slice(0, PICTURES_PER_RUN);
		const taken = unpictured.length ? await covers(store, trip.id) : new Set<string>();
		for (const query of unpictured) {
			const where = places[query];
			const pictures = where ? await findPictures(where.sightsAt ?? where, fetcher) : [];
			sights[query] = [...pictures.filter((one) => !taken.has(one.page)), ...pictures.filter((one) => taken.has(one.page))];
			// Set at once, so what was found stays when the next place fails.
			found.sights = sights;
		}
	} catch (cause) {
		console.error('Looking up the places of a trip failed:', cause);
	}
	if (!Object.keys(found).length) return trip;
	await store.setLookups(trip.id, found).catch((cause) => console.error('Saving what was looked up for a trip failed:', cause));
	return {
		...trip,
		...(found.places ? { places: found.places } : {}),
		...(found.flags ? { flags: found.flags } : {}),
		...(found.sights ? { sights: found.sights } : {})
	};
}

/** The pictures the other trips open with. */
async function covers(store: TripStore, except: string): Promise<Set<string>> {
	const others = (await store.list()).filter((trip) => trip.id !== except && trip.sights);
	return new Set(others.flatMap((trip) => shownPictures(trip)[0]?.picture.page ?? []));
}

/** Whether a trip still waits for its places' sights. */
export const lacksSights = (trip: Trip) => pictureQueries(trip).some((query) => !trip.sights?.[query]);

/** Trips looked up per view of the list; their own pages look up the rest. */
const TRIPS_PER_RUN = 2;

/** For the list of trips: the sights of a few that lack them, one trip after the other, so they see each other's pictures. */
export async function ensureSights(store: TripStore, trips: Trip[], options?: Parameters<typeof ensureLookups>[2]): Promise<void> {
	const waiting = trips.filter(lacksSights);
	// Anywhere in the list, so one that keeps failing doesn't hold up the others.
	const from = Math.floor(Math.random() * waiting.length);
	for (const trip of [...waiting.slice(from), ...waiting.slice(0, from)].slice(0, TRIPS_PER_RUN)) await ensureLookups(store, trip, options);
}

/** At most this long on a page's load; what takes longer goes on in the background, for the next view. */
export async function withinTime<T>(work: Promise<T>, fallback: T, ms = 2500): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<T>((done) => (timer = setTimeout(() => done(fallback), ms)));
	try {
		return await Promise.race([work, late]);
	} finally {
		clearTimeout(timer);
	}
}
