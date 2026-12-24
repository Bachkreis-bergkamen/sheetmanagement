import { runInBackground } from '#lib/server/env.ts';
import { notify } from '#lib/server/push/index.ts';
import type { TripStore } from '#lib/server/trips-store.ts';
import { movesUp, type Trip } from '#lib/trips/trips.ts';
import * as t from '#lib/i18n/texts.ts';

/** Gives the free places to the waiting list, in order, and tells those who move up. */
export async function fillPlaces(store: TripStore, trip: Trip) {
	const participants = await store.participants(trip.id);
	const up = movesUp(trip, participants);
	for (const participant of up) await store.saveParticipant({ ...participant, status: 'angemeldet' });
	if (up.length) runInBackground(notify(up.map((p) => p.email), { title: trip.title, body: t.trips.signup.movedUp(trip.title), url: `/fahrten/${trip.id}`, tag: `fahrt-${trip.id}` }));
}
