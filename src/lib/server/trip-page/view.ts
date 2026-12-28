import { isAdminOnly } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { runInBackground } from '#lib/server/env.ts';
import { getLibrary } from '#lib/server/library.ts';
import { today } from '#lib/server/members.ts';
import { ensureLookups, withinTime } from '#lib/server/trip-geo.ts';
import { openers, pictureQueries } from '#lib/server/trip-picture.ts';
import { flagsOf, tripPhotos, tripPictures, turnOf } from '#lib/server/trip-photos.ts';
import { listPerson } from '#lib/server/trip-lists.ts';
import { childrenIn, eventsInWindow, openTrip, planEventOf, youngOnTrips } from '#lib/server/trips.ts';
import { websiteOf } from '#lib/server/public-trips.ts';
import { albumLink } from '#lib/server/album.ts';
import { isInvited, isPastTrip, localDay, overview, placeLines, selfRoles, signedUp, signupOpen, waitingList, waitsForParent, type Participant } from '#lib/trips/trips.ts';
import { isCarer, listProgress, listsFor } from '#lib/trips/lists.ts';
import { LEGS, costs, feeOf, packedCount, stayKind } from '#lib/trips/organising.ts';

/** A trip (#334): what it is, your sign-up, your child's, and for organisers who comes and its dates. */
export async function tripView(locals: App.Locals, id: string, saved: boolean) {
	const opened = await openTrip(locals, id);
	const { participants, viewer, list, organises, inside, store } = opened;
	// Where the trip goes and its picture, looked up once per place: a little while on this load,
	// the rest in the background for the next one.
	const lookups = ensureLookups(store, opened.trip);
	runInBackground(lookups);
	const trip = await withinTime(lookups, opened.trip);
	const day = today();
	const [found, all] = await Promise.all([tripPhotos(locals, trip.id), store.list().catch(() => [])]);
	const photos = found.get(trip.id) ?? [];
	// This one as just looked up; the others as they are.
	const opener = openers([...all.filter((one) => one.id !== trip.id), trip]).get(trip.id);
	const allOfThem = tripPictures(trip, photos, opener);
	const pictures = turnOf(allOfThem);
	const children = childrenIn(list);
	const mine = participants.find((p) => p.email === viewer.email) ?? null;
	const names = (emails: string[]) => emails.map((email) => list?.membersByEmail.get(email)?.name ?? email);

	// The trip's concerts and rehearsals from the calendar; for organisers also the others on its days.
	const library = await getLibrary().catch(() => null);
	const schedule = library?.schedule.ok ? library.schedule : null;
	const attached = trip.eventIds.flatMap((id) => {
		const event = schedule?.byId.get(id);
		return event ? [planEventOf(event)] : [];
	});
	const pickable = organises && schedule ? eventsInWindow(schedule.events, trip).map((event) => ({ ...event, attached: trip.eventIds.includes(event.id) })) : [];

	const waiting = waitingList(participants);
	const shown = (p: Participant) => ({
		email: p.email,
		name: p.name,
		roles: p.roles,
		arrival: p.arrival,
		departure: p.departure,
		// Notes, and whose parents still have to confirm, are for the organisers only.
		parentPending: organises && waitsForParent(p, children.has(p.email)),
		...(organises ? { note: p.note } : {})
	});
	const invited = (list?.members ?? []).filter((member) => member.status !== 'inaktiv' && !isAdminOnly(member) && isInvited(trip, member));

	// The lists (step 2): how far one's own and one's children's are, and for those who read them, everyone's.
	const entries = await store.lists(trip.id).catch(() => []);
	const listsOf = (email: string, roles: Participant['roles']) => {
		const due = listsFor(trip, roles);
		return { filled: due.filter((kind) => entries.some((entry) => entry.email === email && entry.kind === kind)).length, of: due.length };
	};
	const carer = isCarer(participants, viewer.email);
	const people = [null, ...viewer.children.map((_, i) => String(i + 1))].flatMap((fuer) => {
		const person = listPerson(opened, fuer);
		return person ? [{ person, fuer }] : [];
	});

	// Organising (step 3): where one sleeps and rides, what one pays, how far one's packing is.
	const arrangements = inside ? await store.arrangements(trip.id).catch(() => []) : [];
	const going = signedUp(participants);
	const placesFor = ({ person, fuer }: (typeof people)[number]) => {
		const own = arrangements.find((one) => one.email === person.email);
		const room = trip.rooms?.find((one) => one.id === own?.room);
		const roommates = room ? going.filter((p) => p.email !== person.email && arrangements.some((one) => one.email === p.email && one.room === room.id)).map((p) => p.name) : [];
		const rides = LEGS.flatMap((leg) => {
			const vehicle = trip.vehicles?.find((one) => one.id === own?.rides?.[leg] && one.legs.includes(leg));
			return vehicle ? [{ leg, name: vehicle.name, kind: vehicle.kind, pickups: vehicle.pickups }] : [];
		});
		const fee = feeOf(trip, own);
		return {
			name: person.name,
			fuer,
			mine: person.participant.status === 'angemeldet',
			room: room && { name: room.name, kind: stayKind(room), note: room.note, with: roommates },
			rides,
			fee: trip.fee !== undefined || own?.fee !== undefined ? { amount: fee, paidOn: own?.paidOn } : null,
			packing: packedCount(trip.packing ?? [], own)
		};
	};
	const costSummary = organises ? costs(trip, participants, arrangements) : null;

	return {
		// Its photos and impressions (#66), once it has begun.
		album: await albumLink(locals, 'fahrt', trip.id, trip.firstDay <= day),
		trip: {
			id: trip.id,
			title: trip.title,
			kind: trip.kind,
			firstDay: trip.firstDay,
			lastDay: trip.lastDay,
			known: trip.known,
			stops: trip.stops,
			orchestras: trip.orchestras,
			organisers: trip.organisers,
			organiserNames: names(trip.organisers),
			note: trip.note,
			cap: trip.cap,
			signupUntil: trip.signupUntil,
			lists: trip.lists,
			questions: trip.questions,
			pictureSearch: trip.pictureSearch,
			noPicture: trip.noPicture,
			cover: trip.cover,
			past: isPastTrip(trip, day),
			// Our own photos and the sights of the places, shown in turn; the app serves the images itself.
			pictures,
			flags: flagsOf(trip),
			// The first of our own, for the story; the album has them all.
			photos: photos.slice(0, 6).map((photo) => ({ id: photo.id, caption: photo.caption ?? '' })),
			// Each place with its address, country and flag, as far as OpenStreetMap knows it.
			where: trip.stops.map((stop, i) => {
				const place = trip.places?.[stop.place] ?? null;
				// Its picture among those shown: the first place's may be the organisers' own search.
				const query = i === 0 ? pictureQueries(trip)[0] : stop.place;
				return {
					place: stop.place,
					picture: pictures.findIndex((one) => one.place === query),
					from: stop.from,
					until: stop.until,
					...(place ? { lat: place.lat, lon: place.lon, ...placeLines(stop.place, place), flag: place.countryCode ? (trip.flags?.[place.countryCode] ?? null) : null } : {})
				};
			})
		},
		myLists: people.map(({ person, fuer }) => ({ name: person.name, fuer, ...listsOf(person.email, person.participant.roles) })).filter((one) => one.of > 0),
		listProgress: organises || carer ? listProgress(trip, participants, entries, children) : null,
		// One's own (and one's children's) bed, rides, fee and packing; only for those holding a place.
		arranged: people.map(placesFor).filter((one) => one.mine),
		// The organising pages: rooms and transport also for the Betreuer·innen to read, costs for the organisers.
		organising:
			organises || carer
				? {
						placed: arrangements.filter((one) => going.some((p) => p.email === one.email) && trip.rooms?.some((room) => room.id === one.room)).length,
						stays: trip.rooms?.length ?? 0,
						going: going.length,
						vehicles: trip.vehicles?.length ?? 0,
						costs: costSummary && { unpaid: costSummary.unpaid, payers: costSummary.rows.filter((row) => row.fee > 0).length }
					}
				: null,
		packingItems: trip.packing?.length ?? 0,
		// Whether the orchestra's website shows it, for the organisers.
		website: await websiteOf(trip.id, organises),
		organises,
		inside,
		open: signupOpen(trip, day),
		full: trip.cap !== undefined && signedUp(participants).length >= trip.cap,
		canJoin: !viewer.adminOnly,
		// Whether the trip is for them; organisers of another orchestra may come along, but aren't asked to.
		invited: isInvited(trip, viewer),
		// The roles to pick from: young members only as Musiker·in.
		roles: selfRoles(youngOnTrips(list, viewer.email)),
		// Young members come for the whole trip.
		young: youngOnTrips(list, viewer.email),
		mine: mine && {
			...mine,
			waitPlace: mine.status === 'warteliste' ? waiting.findIndex((p) => p.email === mine.email) + 1 : 0,
			parentPending: waitsForParent(mine, children.has(mine.email))
		},
		// A parent's children (#299), with their sign-up for this trip.
		children: viewer.children.map((email) => {
			const child = participants.find((p) => p.email === email);
			return {
				email,
				name: list?.membersByEmail.get(email)?.name ?? email,
				status: child?.status ?? null,
				confirmedAt: child?.parentConfirmedAt ? localDay(child.parentConfirmedAt, config.timeZone) : null
			};
		}),
		attached,
		pickable,
		signedUp: inside ? signedUp(participants).map(shown) : [],
		waiting: organises ? waiting.map(shown) : [],
		cancelled: organises ? participants.filter((p) => p.status === 'abgemeldet').map(shown) : [],
		overview: organises ? overview(participants, invited, children) : null,
		orchestras: config.orchestras,
		// For the organisers to choose the first picture from.
		covers: organises ? allOfThem.map(({ id, small, title }) => ({ id, small, title })) : [],
		saved,
		// For the facts: how many are coming, and the day to count the sign-up's days from.
		count: signedUp(participants).length,
		today: day
	};
}
