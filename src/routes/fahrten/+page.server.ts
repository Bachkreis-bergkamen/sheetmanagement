import { error, fail, redirect } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { today } from '#lib/server/members.ts';
import { runInBackground } from '#lib/server/env.ts';
import { ensureSights } from '#lib/server/trip-geo.ts';
import { flagsOf, tripPhotos, tripPictures } from '#lib/server/trip-photos.ts';
import { openers } from '#lib/server/trip-picture.ts';
import { tripStore, tripViewer, visibleTrips } from '#lib/server/trips.ts';
import { asksToCome, isActive, isPastTrip, signedUp, tripFromForm } from '#lib/trips/trips.ts';
import type { Actions, PageServerLoad } from './$types';

/** The first words of a trip's description, cut between words. */
function teaser(note = '', max = 220): string {
	const text = note.replace(/\s+/g, ' ').trim();
	return text.length <= max ? text : `${text.slice(0, text.lastIndexOf(' ', max)).replace(/[,;:.–-]+$/, '')} …`;
}

/** Konzert- and Probenfahrten (#334): the ones for you, the next first; a new one for organisers. */
export const load: PageServerLoad = async ({ locals }) => {
	const store = tripStore();
	const viewer = await tripViewer(locals);
	if (!viewer) error(401, t.messages.signInFirst);
	const creates = viewer.edits;
	if (!store) return { state: 'not-set-up' as const, upcoming: [], past: [], creates, orchestras: config.orchestras };

	const day = today();
	const [visible, photos, all] = await Promise.all([visibleTrips(locals), tripPhotos(locals), store.list()]);
	// Among all trips, not only the visible ones, so the list and a trip's page agree.
	const opens = openers(all);
	// Trips nobody has opened yet get their pictures from here, a few each time, for the next view.
	runInBackground(ensureSights(store, visible.map(({ trip }) => trip)));
	const trips = visible.map(({ trip, participants }) => {
		const own = photos.get(trip.id) ?? [];
		const [cover] = tripPictures(trip, own, opens.get(trip.id));
		const mine = participants.find((p) => p.email === viewer.email);
		const children = participants.filter((p) => isActive(p) && viewer.children.includes(p.email));
		return {
			id: trip.id,
			title: trip.title,
			kind: trip.kind,
			firstDay: trip.firstDay,
			lastDay: trip.lastDay,
			known: trip.known,
			places: trip.stops.map((stop) => stop.place),
			// One of our own photos, or a sight of the place.
			cover: cover ? { small: cover.small, large: cover.page ? undefined : cover.src, tall: cover.tall } : null,
			flags: flagsOf(trip),
			// How it was, for the past ones.
			story: teaser(trip.note),
			photos: own.length,
			cap: trip.cap,
			signupUntil: trip.signupUntil,
			signedUp: signedUp(participants).length,
			mine: mine?.status ?? null,
			children: children.map((child) => child.name),
			// Asked to answer: open, not answered, and one of those the trip is for.
			yourTurn: asksToCome(trip, viewer, participants, day),
			past: isPastTrip(trip, day)
		};
	});
	return {
		state: 'ready' as const,
		upcoming: trips.filter((trip) => !trip.past),
		// The latest first.
		past: trips.filter((trip) => trip.past).reverse(),
		creates,
		orchestras: config.orchestras
	};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		requireRight(locals, 'fahrten.bearbeiten');
		const store = tripStore();
		const viewer = await tripViewer(locals);
		if (!store || !viewer) return fail(503, { error: t.trips.notSetUp });
		const result = tripFromForm(await request.formData(), { orchestras: config.orchestras, today: today() });
		if ('problem' in result) return fail(400, { error: t.trips.problems[result.problem] });
		let id: string;
		try {
			({ id } = await store.create(result.trip, viewer.email));
		} catch (cause) {
			console.error('Creating a trip failed:', cause);
			return fail(503, { error: t.trips.failed });
		}
		redirect(303, `/fahrten/${id}`);
	}
};
