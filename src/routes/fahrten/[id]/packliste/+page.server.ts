import { error, fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { withSheetLock } from '#lib/server/sheet-lock.ts';
import { listPerson } from '#lib/server/trip-lists.ts';
import { openTrip } from '#lib/server/trips.ts';
import { newTripId } from '#lib/server/trips-store.ts';
import { PACKING_SUGGESTIONS, packedCount, packingFromText } from '#lib/trips/organising.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * The packing list (#334, step 3): one per trip, made by the organisers; everyone going ticks it
 * off on their phone, and a parent ticks their child's (?fuer=1).
 */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	const opened = await openTrip(locals, params.id);
	const { store, trip, organises, inside } = opened;
	if (!inside) error(404, t.trips.noAccess);
	const fuer = url.searchParams.get('fuer');
	const person = listPerson(opened, fuer);
	const arrangements = await store.arrangements(trip.id);
	const packing = trip.packing ?? [];
	const ticked = person ? (arrangements.find((one) => one.email === person.email)?.packed ?? []) : [];
	// For the organisers: how far everyone is, without what each one ticked.
	const going = opened.participants.filter((p) => p.status === 'angemeldet');
	const ready = going.filter((p) => packing.length && packedCount(packing, arrangements.find((one) => one.email === p.email)).packed === packing.length).length;
	return {
		trip: { id: trip.id, title: trip.title },
		packing,
		ticked,
		person: person && { name: person.name, byParent: person.byParent },
		fuer,
		organises,
		suggestions: PACKING_SUGGESTIONS[trip.kind],
		progress: organises ? { ready, of: going.length } : null
	};
};

export const actions: Actions = {
	tick: async ({ locals, params, request, url }) => {
		const opened = await openTrip(locals, params.id);
		const form = await request.formData();
		const person = listPerson(opened, url.searchParams.get('fuer'));
		if (!person || person.participant.status !== 'angemeldet') error(403, t.messages.noRight);
		const item = String(form.get('item') ?? '');
		// An item the organisers took off the list meanwhile isn't ticked any more.
		if (opened.trip.packing?.some((one) => one.id === item)) await opened.store.tick(opened.trip.id, person.email, item, form.get('packed') === 'on');
		return { saved: true };
	},

	items: async ({ locals, params, request }) => {
		const items = String((await request.formData()).get('items') ?? '');
		// In a turn: items that stay keep the id people ticked, so the list has to be the latest one.
		return withSheetLock(async () => {
			const opened = await openTrip(locals, params.id);
			if (!opened.organises) error(403, t.messages.noRight);
			const packing = packingFromText(items, opened.trip.packing ?? [], newTripId);
			if (!packing) return fail(400, { error: t.trips.organising.problems['too-many'] });
			await opened.store.setOrganising(opened.trip.id, { packing });
			return { saved: true };
		});
	}
};
