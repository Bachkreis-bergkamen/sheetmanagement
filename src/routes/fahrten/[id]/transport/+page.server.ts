import { fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { arrangementOf, organising, organisingReader, youngGoing } from '#lib/server/trip-organising.ts';
import type { OpenedTrip } from '#lib/server/trip-lists.ts';
import { openTrip } from '#lib/server/trips.ts';
import { newTripId } from '#lib/server/trips-store.ts';
import { instrumentsOnTrip } from '#lib/trips/lists.ts';
import { LEGS, VEHICLES_MAX, VEHICLE_KINDS, pickupsText, rideBoard, ridesWith, vehicleFromForm, type Leg } from '#lib/trips/organising.ts';
import type { Actions, PageServerLoad } from './$types';

/** Transport (#334, step 3): the bus, cars and trains there and back, who goes in which, and the big instruments. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const opened = await openTrip(locals, params.id);
	const { organises } = organisingReader(opened);
	const { store, trip, participants } = opened;
	const leg: Leg = url.searchParams.get('weg') === 'rueck' ? 'rueck' : 'hin';
	const [arrangements, entries] = await Promise.all([store.arrangements(trip.id), store.lists(trip.id)]);
	const instruments = await store.instruments(participants.filter((p) => p.status === 'angemeldet').map((p) => p.email)).catch(() => []);
	const { bulky } = instrumentsOnTrip(participants, entries, instruments);
	const board = rideBoard(trip, leg, participants, arrangements, entries, youngGoing(opened), bulky);
	return {
		trip: { id: trip.id, title: trip.title, firstDay: trip.firstDay, lastDay: trip.lastDay },
		organises,
		leg,
		legs: LEGS,
		kinds: VEHICLE_KINDS,
		vehicles: board.units.map((unit) => ({ ...unit, pickupsText: pickupsText(unit.unit.pickups) })),
		// Vehicles of the other way only, so the organisers see them exist.
		elsewhere: (trip.vehicles ?? []).filter((vehicle) => !vehicle.legs.includes(leg)).length,
		unplaced: board.unplaced,
		bulky: bulky.map((row) => ({ email: row.instrument.email, person: row.person, name: row.instrument.name }))
	};
};

const legOf = (form: FormData): Leg => (form.get('leg') === 'rueck' ? 'rueck' : 'hin');

/** Takes everyone out of the seats this says are gone. */
async function clearSeats({ store, trip }: OpenedTrip, gone: (vehicle: string, leg: Leg) => boolean) {
	const changes = (await store.arrangements(trip.id)).flatMap(({ email, rides = {} }) => {
		const kept = Object.fromEntries(LEGS.flatMap((leg) => (rides[leg] && !gone(rides[leg], leg) ? [[leg, rides[leg]]] : [])));
		return Object.keys(kept).length < Object.keys(rides).length ? [{ email, change: { rides: kept } }] : [];
	});
	await store.changeArrangements(trip.id, changes);
}

export const actions: Actions = {
	save: (event) =>
		organising(event, async (opened, form) => {
			const parsed = vehicleFromForm(form);
			const id = String(form.get('id') ?? '');
			if ('problem' in parsed) return fail(400, { error: t.trips.organising.problems[parsed.problem], id });
			const vehicles = opened.trip.vehicles ?? [];
			if (!id && vehicles.length >= VEHICLES_MAX) return fail(400, { error: t.trips.organising.problems['too-many'], id });
			const known = vehicles.some((vehicle) => vehicle.id === id);
			const saved = known ? vehicles.map((vehicle) => (vehicle.id === id ? { ...parsed.vehicle, id } : vehicle)) : [...vehicles, { ...parsed.vehicle, id: newTripId() }];
			await opened.store.setOrganising(opened.trip.id, { vehicles: saved });
			// A way it no longer goes: those riding it that way have no seat now.
			if (known) await clearSeats(opened, (vehicle, leg) => vehicle === id && !parsed.vehicle.legs.includes(leg));
			return { saved: true };
		}),

	remove: (event) =>
		organising(event, async (opened, form) => {
			const id = String(form.get('id') ?? '');
			await opened.store.setOrganising(opened.trip.id, { vehicles: (opened.trip.vehicles ?? []).filter((vehicle) => vehicle.id !== id) });
			await clearSeats(opened, (vehicle) => vehicle === id);
			return { saved: true };
		}),

	/**
	 * Everyone without a seat this way into one vehicle: the usual case, the whole group in one
	 * bus or plane. For the other way too where it goes both and they have nothing there yet.
	 */
	everyone: (event) =>
		organising(event, async (opened, form) => {
			const leg = legOf(form);
			const vehicle = (opened.trip.vehicles ?? []).find((one) => one.id === String(form.get('unit') ?? '') && one.legs.includes(leg));
			if (!vehicle) return fail(400, { error: t.trips.organising.problems.gone, id: '' });
			const known = new Set((opened.trip.vehicles ?? []).filter((one) => one.legs.includes(leg)).map((one) => one.id));
			const arrangements = await opened.store.arrangements(opened.trip.id);
			const changes = opened.participants
				.filter((p) => p.status === 'angemeldet')
				.map(({ email }) => ({ email, own: arrangements.find((one) => one.email === email) }))
				.filter(({ own }) => !own?.rides?.[leg] || !known.has(own.rides[leg]))
				.map(({ email, own }) => ({ email, change: { rides: ridesWith(own, vehicle, leg) } }));
			await opened.store.changeArrangements(opened.trip.id, changes);
			return { saved: true };
		}),

	/** Someone into a vehicle for one way (and the other, when it goes both and they have none), or out. */
	assign: (event) =>
		organising(event, async (opened, form) => {
			const id = String(form.get('unit') ?? '');
			const leg = legOf(form);
			const vehicle = (opened.trip.vehicles ?? []).find((one) => one.id === id && one.legs.includes(leg));
			const arrangement = await arrangementOf(opened, String(form.get('email') ?? ''));
			if (!arrangement || (id && !vehicle)) return fail(400, { error: t.trips.organising.problems.gone, id: '' });
			await opened.store.changeArrangements(opened.trip.id, [{ email: arrangement.email, change: { rides: ridesWith(arrangement, vehicle, leg) } }]);
			return { saved: true };
		})
};
