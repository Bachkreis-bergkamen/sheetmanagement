import type { Trip, TripPicture } from '#lib/trips/trips.ts';
import { config } from '#lib/config/index.ts';

/**
 * Pictures of the place a trip goes to (#334): the best-known sights nearby with a good photo.
 * Several, so a header has something to turn through, and two trips to Sevilla don't look alike.
 * A town's own "image" on Wikidata is often an aerial view or its station, so instead Wikidata is
 * asked for the things around the place's coordinates (from OpenStreetMap, see trip-geo.ts),
 * ranked by how many Wikipedias have an article on them and whether they are a monument or an
 * attraction: the Kölner Dom in Köln, the Duomo in Florence. Their photos on Wikimedia Commons are then weighed: large, wider than tall, not taken
 * from above, and better still when Commons marks them as quality or featured pictures.
 *
 * The app serves the chosen image from its own address (/fahrten/[id]/bild), so members'
 * browsers never ask Wikimedia themselves.
 */

/** Wikimedia asks automated clients to say who they are. */
const USER_AGENT = 'sheetmanagement-trips/1.0 (https://github.com/Bachkreis-bergkamen/sheetmanagement)';
/** Sharp in the page's header on a sharp display; Commons rounds wider requests up to 3840. */
const WIDTH = 1920;
/** Smaller photos look soft in the header. */
const MIN_WIDTH = 1400;
/** How far around the place to look, in kilometres. */
const RADIUS_KM = 5;

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** At most this many pictures a trip; a long tour shows its first places. */
const PICTURES_MAX = 8;
/** At most this many sights kept for a place. */
const SIGHTS_MAX = 6;
/** Below this a place has nothing more to show: the hostel's village has its harbour, not its savings bank. */
const WORTH_SHOWING = 2;

/**
 * What the trip's pictures are looked up for, in their order: the first place (or the organisers'
 * own words instead), then the other places. None when the pictures are switched off.
 */
export function pictureQueries(trip: Pick<Trip, 'pictureSearch' | 'noPicture' | 'stops'>): string[] {
	if (trip.noPicture) return [];
	const first = (trip.pictureSearch ?? trip.stops[0]?.place ?? '').trim();
	return [...new Set([first, ...trip.stops.slice(1).map((stop) => stop.place.trim())].filter(Boolean))].slice(0, PICTURES_MAX);
}

type Pictured = Pick<Trip, 'pictureSearch' | 'noPicture' | 'stops' | 'cover' | 'sights' | 'pictures'>;

/**
 * Every picture of the trip with its place, the first of each place before anyone's second; two
 * places near each other may find the same one, there once. The organisers' choice comes first.
 */
export function allPictures(trip: Pictured): { place: string; picture: TripPicture }[] {
	const seen = new Set<string>();
	const places = pictureQueries(trip).map((place) => {
		const old = trip.pictures?.[place];
		return { place, found: trip.sights?.[place] ?? (old ? [old] : []) };
	});
	const all = Array.from({ length: SIGHTS_MAX }, (_, nth) => places.flatMap(({ place, found }) => (found[nth] ? [{ place, picture: found[nth] }] : [])))
		.flat()
		.filter(({ picture }) => !seen.has(picture.url) && seen.add(picture.url));
	return [...all.filter(({ picture }) => picture.page === trip.cover), ...all.filter(({ picture }) => picture.page !== trip.cover)];
}

/** The pictures the trip's page turns through. */
export const shownPictures = (trip: Pictured) => allPictures(trip).slice(0, PICTURES_MAX);

/**
 * The sight each trip opens with, by the trip's id: the first one no earlier trip opens with, so
 * two trips to Sevilla don't look alike. With more trips to a town than sights there, the one
 * used least, and of those the one not seen for longest, so two trips in a row differ. The
 * organisers' choice stays, and counts as used from the start.
 */
export function openers(trips: (Pictured & Pick<Trip, 'id' | 'firstDay'>)[]): Map<string, string> {
	const opens = new Map<string, string>();
	const used = new Map<string, number>();
	/** When a sight was last opened with, counted in trips. */
	const last = new Map<string, number>();
	const open = (id: string, page: string) => {
		opens.set(id, page);
		used.set(page, (used.get(page) ?? 0) + 1);
		last.set(page, opens.size);
	};
	const waiting: { id: string; pages: string[] }[] = [];
	// By day, so every page comes to the same answer.
	for (const trip of [...trips].sort((a, b) => a.firstDay.localeCompare(b.firstDay) || a.id.localeCompare(b.id))) {
		const pages = shownPictures(trip).map(({ picture }) => picture.page);
		if (trip.cover && pages[0] === trip.cover) open(trip.id, trip.cover);
		else if (pages.length) waiting.push({ id: trip.id, pages });
	}
	for (const { id, pages } of waiting) {
		// The sort keeps the sights' own order where nothing else decides.
		const [page] = [...pages].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0) || (last.get(a) ?? 0) - (last.get(b) ?? 0));
		open(id, page);
	}
	return opens;
}

/** A short name for a picture in the app's own addresses, so another picture never comes from the browser's cache. */
export function pictureKey({ url }: Pick<TripPicture, 'url'>): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < url.length; i++) hash = Math.imul(hash ^ url.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(36);
}

/** Where the app serves a trip's picture. */
export const pictureSrc = (tripId: string, picture: Pick<TripPicture, 'url'>) => `/fahrten/${tripId}/bild?b=${pictureKey(picture)}`;

/** Where Commons keeps its images; the app fetches the picture from nowhere else. */
export function isWikimediaImage(url: string): boolean {
	try {
		const { protocol, hostname } = new URL(url);
		return protocol === 'https:' && (hostname === 'upload.wikimedia.org' || hostname === 'thumb.wikimedia.org');
	} catch {
		return false;
	}
}

/** The image's address without Commons' "utm_" tracking parameters. */
const cleanUrl = (url: string) => {
	const clean = new URL(url);
	for (const key of [...clean.searchParams.keys()]) if (key.startsWith('utm_')) clean.searchParams.delete(key);
	return clean.toString();
};

/**
 * The same image smaller, for the list of trips. Commons makes thumbnails only in its standard
 * widths (…, 330, 500, 960, 1280, 1920) and answers 400 to any other, so this is one of them:
 * 960, sharp on a phone's card at two or three pixels per point.
 */
export const smaller = (url: string, width = 960) => url.replace(/\/\d+px-([^/?]+)/, `/${width}px-$1`);

/** Text from the HTML Commons gives for the author: "<a …>Jane Doe</a>" → "Jane Doe". */
/** The few entities Commons uses, decoded in one pass, so "&amp;lt;" stays "&lt;" and nothing is decoded twice. */
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', '#39': "'", '#039': "'", nbsp: ' ', lt: '<', gt: '>' };

/**
 * Text from the HTML Commons gives for the author: "<a …>Jane Doe</a>" → "Jane Doe". The tags go
 * first, then the entities; angle brackets left after that go too, so no tag can come out of it.
 * Svelte escapes the text anyway; this is for a clean credit line.
 */
export const plain = (html = '') =>
	html
		.replace(/<[^>]*>/g, ' ')
		.replace(/&(amp|quot|#0?39|nbsp|lt|gt);/g, (_, name: string) => ENTITIES[name])
		.replace(/[<>]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 200);

/**
 * Not sights, however many articles they have: stations and stops, streets, people, companies,
 * banks, schools, universities, hospitals, power stations, clubs, trade fairs and festivals,
 * football grounds, metros, international organisations, broadcasters, learned societies, rivers
 * and nature reserves (photographed anywhere along them).
 */
const NOT_SIGHTS = [
	'Q55488', 'Q18543139', 'Q1339195', 'Q928830', 'Q2175765', 'Q55485', 'Q4663385', 'Q12819564', 'Q1793804', 'Q953806',
	'Q79007', 'Q34442', 'Q5', 'Q4830453', 'Q783794', 'Q22687', 'Q3914', 'Q9842', 'Q3918', 'Q875538', 'Q902104', 'Q16917',
	'Q159719', 'Q847017', 'Q57305', 'Q132241', 'Q15275719', 'Q1248784',
	'Q1154710', 'Q5503', 'Q245065', 'Q484652', 'Q1126006', 'Q955824', 'Q4022', 'Q179049'
];

/** The query for Wikidata: things with a photo around a point, the most-linked first. */
export function sightsQuery(lat: number, lon: number, radiusKm = RADIUS_KM): string {
	return `SELECT ?item ?itemLabel ?image ?links ?dist ?town ?sight WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?loc . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral ; wikibase:radius "${radiusKm}" ; wikibase:distance ?dist . }
  ?item wdt:P18 ?image ; wikibase:sitelinks ?links .
  BIND(EXISTS { ?item wdt:P1082 [] } AS ?town)
  BIND(EXISTS { ?item wdt:P1435 [] } || EXISTS { ?item wdt:P31 wd:Q570116 } AS ?sight)
  FILTER NOT EXISTS { ?item wdt:P36 [] }
  FILTER NOT EXISTS { ?item wdt:P580 [] }
  FILTER NOT EXISTS { ?item wdt:P585 [] }
  FILTER NOT EXISTS { ?item wdt:P170 [] }
  FILTER NOT EXISTS { VALUES ?not { ${NOT_SIGHTS.map((id) => `wd:${id}`).join(' ')} } ?item wdt:P31 ?not }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${config.locale.slice(0, 2) || 'de'},en" . }
} ORDER BY DESC(?links) LIMIT 45`;
}

export interface Candidate {
	title: string;
	/** The file's name on Commons, with spaces. */
	file: string;
	/** How many Wikipedias have an article on it. */
	links: number;
	/** How far from the place, in kilometres. */
	km: number;
	/** A town or village: its photo is weighed on its own, not by its many articles. */
	town: boolean;
	/** A listed monument or a tourist attraction. */
	sight: boolean;
}

/** What still gets through by its kind and is no sight by its name. */
const NO_SIGHT_NAME = /bahnhof|station|haltestelle|flughafen|flugplatz|airport|stadion|stadium|estadio|arena|metro\b|u-bahn|underground|straßenbahn|universität|university|gymnasium|circuit|grand prix|großer preis|linie \d|hafen in|häfen/i;

export interface Photo {
	width: number;
	height: number;
	/** Commons' categories of the file, "|"-separated. */
	categories: string;
}

/**
 * How good a candidate is for the header: well-known and close first, then a large, wide photo,
 * better still a quality or featured one; hardly ever a photo from above. Null: not usable at all.
 */
export function score(candidate: Candidate, photo: Photo | undefined): number | null {
	if (!photo || !/\.(jpe?g|webp)$/i.test(candidate.file)) return null;
	if (photo.width < MIN_WIDTH || photo.width / photo.height < 0.6) return null;
	if (NO_SIGHT_NAME.test(candidate.title)) return null;
	const known = candidate.town ? 2.6 : Math.log(candidate.links + 1);
	const quality = /Quality images|Featured pictures|Valued images|Pictures of the day|Exzellente Bilder/i.test(photo.categories) ? 0.7 : 0;
	const wide = photo.width >= photo.height * 1.2 ? 0.5 : 0;
	const above = /aerial|luftbild|luftaufnahme|from above|from the air|drone|von oben/i.test(photo.categories) ? 1.2 : 0;
	// A sight should be close; the town is the town even from its edge, where hostels often are.
	return known - (candidate.town ? 0.1 : 0.25) * candidate.km + (candidate.sight ? 1.2 : 0) + quality + wide - above;
}

/** Throws when Wikimedia doesn't answer, so the place is looked up again another time instead of staying without a picture. */
async function json<T>(fetcher: Fetcher, url: string, accept = 'application/json'): Promise<T> {
	const response = await fetcher(url, { headers: { 'user-agent': USER_AGENT, accept }, signal: AbortSignal.timeout(15_000) });
	if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
	return (await response.json()) as T;
}

const sparql = <T>(fetcher: Fetcher, query: string) =>
	json<{ results?: { bindings?: T[] } }>(fetcher, `https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`, 'application/sparql-results+json').then((found) => found.results?.bindings ?? []);

/** Where a country or region has its sights: its capital, else its own point on Wikidata. */
export async function capitalOf(wikidata: string, fetcher: Fetcher = fetch): Promise<{ lat: number; lon: number } | null> {
	if (!/^Q\d+$/.test(wikidata)) return null;
	const [row] = await sparql<{ loc: { value: string } }>(
		fetcher,
		`SELECT ?loc WHERE { { wd:${wikidata} wdt:P36 ?capital . ?capital wdt:P625 ?loc . BIND(0 AS ?nth) } UNION { wd:${wikidata} wdt:P625 ?loc . BIND(1 AS ?nth) } } ORDER BY ?nth LIMIT 1`
	);
	const [, lon, lat] = /^Point\((\S+) (\S+)\)$/.exec(row?.loc.value ?? '') ?? [];
	return lat ? { lat: Number(lat), lon: Number(lon) } : null;
}

interface Binding {
	item: { value: string };
	itemLabel?: { value: string };
	image: { value: string };
	links: { value: string };
	dist: { value: string };
	town?: { value: string };
	sight?: { value: string };
}

interface ImageInfo {
	thumburl?: string;
	descriptionurl?: string;
	width?: number;
	height?: number;
	extmetadata?: Record<string, { value?: string }>;
}

/** The best photos of the sights around a place, the best first; none when there's none good enough. */
export async function findPictures({ lat, lon }: { lat: number; lon: number }, fetcher: Fetcher = fetch): Promise<TripPicture[]> {
	const sights = await sparql<Binding>(fetcher, sightsQuery(lat, lon));
	const seen = new Set<string>();
	let candidates: Candidate[] = sights.flatMap((row) => {
		const file = decodeURIComponent(row.image.value.split('/').pop() ?? '').replace(/_/g, ' ');
		if (!file || seen.has(file)) return [];
		seen.add(file);
		return [{ title: row.itemLabel?.value ?? '', file, links: Number(row.links.value) || 0, km: Number(row.dist.value) || 0, town: row.town?.value === 'true', sight: row.sight?.value === 'true' }];
	});
	// Only the place's own town: a neighbouring one is somewhere else.
	const nearestTown = Math.min(...candidates.filter((one) => one.town).map((one) => one.km));
	candidates = candidates.filter((one) => !one.town || one.km === nearestTown);
	if (!candidates.length) return [];

	// Every photo's size and categories in one request.
	const info = await json<{ query?: { pages?: { title: string; imageinfo?: ImageInfo[] }[] } }>(
		fetcher,
		`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
			action: 'query',
			format: 'json',
			formatversion: '2',
			titles: candidates.map((candidate) => `File:${candidate.file}`).join('|'),
			prop: 'imageinfo',
			iiprop: 'url|size|extmetadata',
			iiurlwidth: String(WIDTH),
			iiextmetadatafilter: 'Artist|LicenseShortName|Categories'
		})}`
	);
	const images = new Map((info.query?.pages ?? []).map((page) => [page.title.replace(/^[^:]+:/, ''), page.imageinfo?.[0]]));
	const ranked = candidates
		.map((candidate) => {
			const image = images.get(candidate.file);
			const photo = image?.width && image.height ? { width: image.width, height: image.height, categories: image.extmetadata?.Categories?.value ?? '' } : undefined;
			return { candidate, image, value: score(candidate, photo) };
		})
		.filter((one): one is typeof one & { value: number; image: ImageInfo & { thumburl: string } } => one.value !== null && !!one.image?.thumburl && isWikimediaImage(one.image.thumburl))
		.sort((a, b) => b.value - a.value);
	const titles = new Set<string>();
	return ranked
		.filter(({ candidate, value }, i) => (i === 0 || value >= WORTH_SHOWING) && !titles.has(candidate.title) && titles.add(candidate.title))
		.slice(0, SIGHTS_MAX)
		.map(({ candidate, image }) => {
			const artist = plain(image.extmetadata?.Artist?.value);
			const license = plain(image.extmetadata?.LicenseShortName?.value);
			return {
				url: cleanUrl(image.thumburl),
				page: image.descriptionurl ?? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(candidate.file)}`,
				title: candidate.title,
				...(artist ? { artist } : {}),
				...(license ? { license } : {}),
				...((image.height ?? 0) > (image.width ?? 0) ? { tall: true } : {})
			};
		});
}
