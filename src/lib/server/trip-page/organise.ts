import { error, fail, redirect } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { runInBackground } from '#lib/server/env.ts';
import { getLibrary } from '#lib/server/library.ts';
import { notify } from '#lib/server/push/index.ts';
import { today } from '#lib/server/members.ts';
import { setPublicTrip } from '#lib/server/public-trips.ts';
import { withSheetLock } from '#lib/server/sheet-lock.ts';
import { ensureLookups } from '#lib/server/trip-geo.ts';
import { eventsInWindow, openTrip } from '#lib/server/trips.ts';
import { tripFromForm } from '#lib/trips/trips.ts';
import * as t from '#lib/i18n/texts.ts';
import { fillPlaces } from './places.ts';

/** What only the trip's organisers may do. Changes to who has a place take turns with the sign-ups. */

/** The trip's own details. */
export function updateTrip(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, trip, organises } = await openTrip(locals, id);
		if (!organises) error(403, t.messages.noRight);
		const result = tripFromForm(await request.formData(), { orchestras: config.orchestras, today: today() });
		if ('problem' in result) return fail(400, { editError: t.trips.problems[result.problem] });
		await store.update(trip.id, result.trip);
		// More places now: the waiting list moves up.
		await fillPlaces(store, { ...trip, ...result.trip });
		// Another place: its address, flag and picture, looked up while the page reloads.
		const changed = await store.get(trip.id);
		if (changed) runInBackground(ensureLookups(store, changed));
		return { edited: true };
	});
}

/** Which dates from the calendar belong to the trip. */
export async function saveEvents(locals: App.Locals, id: string, request: Request) {
	const { store, trip, organises } = await openTrip(locals, id);
	if (!organises) error(403, t.messages.noRight);
	const ticked = new Set((await request.formData()).getAll('event').map(String));
	const library = await getLibrary();
	const window = library.schedule.ok ? eventsInWindow(library.schedule.events, trip).map((event) => event.id) : [];
	// Events outside the window stay as they were: the form only shows those inside.
	await store.setEvents(trip.id, [...trip.eventIds.filter((id) => !window.includes(id)), ...window.filter((id) => ticked.has(id))]);
	return { eventsSaved: true };
}

/** Someone from the waiting list gets a place, also beyond the limit. */
export function moveUp(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, trip, participants, organises } = await openTrip(locals, id);
		if (!organises) error(403, t.messages.noRight);
		const email = String((await request.formData()).get('email') ?? '');
		const participant = participants.find((p) => p.email === email);
		if (participant) {
			await store.saveParticipant({ ...participant, status: 'angemeldet' });
			runInBackground(notify([email], { title: trip.title, body: t.trips.signup.movedUp(trip.title), url: `/fahrten/${trip.id}`, tag: `fahrt-${trip.id}` }));
		}
		return { saved: true };
	});
}

/** Takes someone's sign-up away. */
export function removeParticipant(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, trip, participants, organises } = await openTrip(locals, id);
		if (!organises) error(403, t.messages.noRight);
		const email = String((await request.formData()).get('email') ?? '');
		const participant = participants.find((p) => p.email === email);
		await store.removeParticipant(trip.id, email);
		if (participant?.status === 'angemeldet') await fillPlaces(store, trip);
		return { saved: true };
	});
}

/** Deletes the trip with everything in it. */
export async function removeTrip(locals: App.Locals, id: string) {
	const { store, trip, organises } = await openTrip(locals, id);
	if (!organises) error(403, t.messages.noRight);
	await setPublicTrip(trip.id, null);
	await store.remove(trip.id);
	redirect(303, '/fahrten');
}
