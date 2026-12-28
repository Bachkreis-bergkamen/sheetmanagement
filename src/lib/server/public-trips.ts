import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { tripDates, type Trip } from '#lib/trips/trips.ts';
import { readState, recordIn, sortedByKey, writeState } from './app-state.ts';
import { features } from './env.ts';
import { bilingual, field, TEXT_MAX, type Bilingual, type PublicConcert, type PublicFeed } from './public-concerts.ts';
import { openTrip, tripStore } from './trips.ts';

/**
 * Trips for the orchestra's own website (#334), next to its concerts (public-concerts.ts). Only
 * trips an organiser published, and of those only what is meant for everyone: title, days,
 * orchestras, what the organiser wrote, and the published concerts on the way. Nothing about who
 * comes along, the plan, rooms or lists, and none of the organisers' own note. The places are
 * left out unless the organiser ticks them: before a trip they tell everyone where young players
 * will be staying.
 */

/** Bumped when a field changes meaning or goes away; new fields don't bump it. */
export const TRIPS_FEED_VERSION = 1;

/** What an organiser chose for the website; a trip with an entry is published. */
export interface PublicTripDetails {
	text?: Bilingual;
	/** The trip's places may be shown, with a rough position for a map. */
	places?: boolean;
}

export interface PublicTrip {
	/** The trip in /api/fotos?fahrt=…. */
	id: string;
	/** "italienreise-2027"; stays the same when the title changes. */
	slug: string;
	title: string;
	kind: Trip['kind'];
	firstDay: string;
	lastDay: string;
	/** Only the month or year is known; the days are then its first and last. */
	known?: 'month' | 'year';
	/** "1.–5. Mai 2027", in the deployment's language. */
	dateText: string;
	/** Short names; empty: all of them. */
	orchestras: string[];
	text?: Bilingual;
	/** Only when the organiser chose to show them; the position is rounded to about a kilometre. */
	stops?: { place: string; from: string; until: string; lat?: number; lon?: number }[];
	/** Its published concerts, as in /api/konzerte; none for a Probenfahrt. */
	concerts: Pick<PublicConcert, 'id' | 'slug' | 'title' | 'date'>[];
}

export interface PublicTripFeed {
	upcoming: PublicTrip[];
	/** Newest first. */
	past: PublicTrip[];
}

type Published = Map<string, PublicTripDetails>;

/** What is published, by trip id, with the app's own state. */
const KEY = 'public-trips';

const stored = () => readState(KEY, (value): Published => new Map(Object.entries(recordIn<PublicTripDetails>(value))));

export const publishedTrips = (): Promise<Published> => stored().catch(() => new Map());

/** Publishes a trip with these details, or withdraws it with null. */
export async function setPublicTrip(id: string, details: PublicTripDetails | null): Promise<void> {
	const all = await stored();
	if (details) all.set(id, details);
	else all.delete(id);
	await writeState(KEY, sortedByKey(all));
}

export function readTripDetails(form: FormData): PublicTripDetails {
	const text = bilingual(field(form, 'textDe', TEXT_MAX), field(form, 'textEn', TEXT_MAX));
	return { ...(text ? { text } : {}), ...(form.get('places') === 'on' ? { places: true } : {}) };
}

/** Two decimals: the town, not the house. */
const rough = (degrees: number) => Math.round(degrees * 100) / 100;

function publicTrip(trip: Trip, details: PublicTripDetails, concerts: PublicConcert[], locale: string): PublicTrip {
	return {
		id: trip.id,
		slug: trip.slug,
		title: trip.title,
		kind: trip.kind,
		firstDay: trip.firstDay,
		lastDay: trip.lastDay,
		...(trip.known ? { known: trip.known } : {}),
		dateText: tripDates(trip, locale),
		orchestras: trip.orchestras,
		...(details.text ? { text: details.text } : {}),
		...(details.places
			? {
					stops: trip.stops.map(({ place, from, until }) => {
						const found = trip.places?.[place];
						return { place, from, until, ...(found ? { lat: rough(found.lat), lon: rough(found.lon) } : {}) };
					})
				}
			: {}),
		concerts: trip.kind === 'konzertfahrt' ? concerts.filter((concert) => trip.eventIds.includes(concert.id)).map(({ id, slug, title, date }) => ({ id, slug, title, date })) : []
	};
}

/** The published trips: those still to come or under way soonest first, past ones newest first. */
export function publicTripFeed(trips: Trip[], published: Published, concerts: PublicFeed, today: string, locale: string): PublicTripFeed {
	// In the order they're played.
	const all = [...concerts.past].reverse().concat(concerts.upcoming);
	const shown = trips
		.flatMap((trip) => {
			const details = published.get(trip.id);
			return details ? [publicTrip(trip, details, all, locale)] : [];
		})
		.sort((a, b) => a.firstDay.localeCompare(b.firstDay));
	return { upcoming: shown.filter((trip) => trip.lastDay >= today), past: shown.filter((trip) => trip.lastDay < today).reverse() };
}

/** Says on each concert which published trip it belongs to: "Teil der Italienreise 2027". */
export function nameTrips(concerts: PublicFeed, trips: Trip[], published: Published): void {
	const shown = trips.filter((trip) => trip.kind === 'konzertfahrt' && published.has(trip.id));
	for (const concert of [...concerts.upcoming, ...concerts.past]) {
		const trip = shown.find((one) => one.eventIds.includes(concert.id));
		if (trip) concert.trip = { slug: trip.slug, title: trip.title };
	}
}

/** Every trip and what is published of them; empty while trips are off, not set up, or can't be read. */
export async function tripsForWebsite(): Promise<{ trips: Trip[]; published: Published }> {
	const store = features().trips ? tripStore() : null;
	const none = { trips: [], published: new Map() };
	if (!store) return none;
	try {
		const published = await stored();
		return published.size ? { trips: await store.list(), published } : none;
	} catch (cause) {
		console.error('Reading the trips for the website failed:', cause);
		return none;
	}
}

/** What the trip's page shows its organisers; null for everyone else. */
export async function websiteOf(id: string, organises: boolean): Promise<{ published: boolean; details: PublicTripDetails } | null> {
	if (!organises) return null;
	const details = (await publishedTrips()).get(id);
	return { published: !!details, details: details ?? {} };
}

/** The organiser publishes the trip, changes what the website shows of it, or withdraws it. */
export async function saveWebsite(locals: App.Locals, id: string, request: Request) {
	const { trip, organises } = await openTrip(locals, id);
	if (!organises) error(403, t.messages.noRight);
	const form = await request.formData();
	const withdraw = form.get('withdraw') === 'on';
	await setPublicTrip(trip.id, withdraw ? null : readTripDetails(form));
	return { websiteSaved: withdraw ? ('withdrawn' as const) : ('published' as const) };
}
