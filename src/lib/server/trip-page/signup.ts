import { error, fail, redirect } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { today } from '#lib/server/members.ts';
import { withSheetLock } from '#lib/server/sheet-lock.ts';
import { openTrip, youngOnTrips } from '#lib/server/trips.ts';
import { isActive, placeFor, signupFromForm, signupOpen } from '#lib/trips/trips.ts';
import * as t from '#lib/i18n/texts.ts';
import { fillPlaces } from './places.ts';

/*
 * Each change reads who has a place and then saves, so they take turns: two people signing up
 * at the same moment must not both get the last place.
 */

/** Now, as the store keeps it. */
const now = () => new Date().toISOString();

/** The member signs up, or changes their sign-up. */
export function signUp(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, trip, participants, viewer, list } = await openTrip(locals, id);
		if (viewer.adminOnly) return fail(403, { error: t.trips.signup.noAdmin });
		const own = participants.find((p) => p.email === viewer.email);
		// After the deadline only the organisers change a sign-up.
		if (!signupOpen(trip, today())) return fail(409, { error: t.trips.signup.problems.closed });
		const parsed = signupFromForm(await request.formData(), trip, { minor: youngOnTrips(list, viewer.email) });
		if ('problem' in parsed) return fail(400, { error: t.trips.signup.problems[parsed.problem] });
		const status = placeFor(trip, participants, viewer.email);
		// Signing up again after a no, or for the first time: the waiting list counts from now.
		const keepsTurn = own && isActive(own);
		try {
			await store.saveParticipant({
				tripId: trip.id,
				email: viewer.email,
				name: viewer.name,
				status: keepsTurn ? own.status : status,
				...parsed,
				signedUpAt: keepsTurn ? own.signedUpAt : now(),
				// A parent's confirmation holds for this sign-up, not for one after a no.
				...(keepsTurn && own.parentConfirmedBy ? { parentConfirmedBy: own.parentConfirmedBy, parentConfirmedAt: own.parentConfirmedAt } : {})
			});
		} catch (cause) {
			console.error('Saving a trip sign-up failed:', cause);
			return fail(503, { error: t.trips.failed });
		}
		redirect(303, `/fahrten/${trip.id}?gespeichert`);
	});
}

/** The member doesn't come; their place goes to the waiting list. */
export function decline(locals: App.Locals, id: string) {
	return withSheetLock(async () => {
		const { store, trip, participants, viewer } = await openTrip(locals, id);
		if (viewer.adminOnly) return fail(403, { error: t.trips.signup.noAdmin });
		if (!signupOpen(trip, today())) return fail(409, { error: t.trips.signup.problems.closed });
		const own = participants.find((p) => p.email === viewer.email);
		await store.saveParticipant({
			...(own ?? { tripId: trip.id, email: viewer.email, roles: ['musiker' as const] }),
			name: viewer.name,
			status: 'abgemeldet',
			signedUpAt: now(),
			parentConfirmedBy: undefined,
			parentConfirmedAt: undefined
		});
		if (own?.status === 'angemeldet') await fillPlaces(store, trip);
		redirect(303, `/fahrten/${trip.id}?gespeichert`);
	});
}

/** A parent confirms (or withdraws) their child's sign-up (#299). */
export function confirmChild(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, participants, viewer } = await openTrip(locals, id);
		const child = normalizeEmail(String((await request.formData()).get('child') ?? ''));
		const participant = participants.find((p) => p.email === child);
		if (!viewer.children.includes(child) || !participant || !isActive(participant)) error(403, t.messages.noRight);
		await store.saveParticipant({ ...participant, parentConfirmedBy: viewer.email, parentConfirmedAt: now() });
		return { saved: true };
	});
}

/** A parent takes their child off the trip. */
export function withdrawChild(locals: App.Locals, id: string, request: Request) {
	return withSheetLock(async () => {
		const { store, trip, participants, viewer } = await openTrip(locals, id);
		const child = normalizeEmail(String((await request.formData()).get('child') ?? ''));
		const participant = participants.find((p) => p.email === child);
		if (!viewer.children.includes(child) || !participant) error(403, t.messages.noRight);
		await store.saveParticipant({ ...participant, status: 'abgemeldet', parentConfirmedBy: undefined, parentConfirmedAt: undefined });
		if (participant.status === 'angemeldet') await fillPlaces(store, trip);
		return { saved: true };
	});
}
