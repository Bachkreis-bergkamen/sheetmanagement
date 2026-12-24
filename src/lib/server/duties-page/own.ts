import { error, fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { rideFromForm } from '#lib/duties/duties.ts';
import { dutyPerson } from '#lib/server/duties.ts';
import * as t from '#lib/i18n/texts.ts';
import { dateOf, failed, jobIn } from './date.ts';

/** What members and parents do for themselves. */

/** A place for oneself. */
export async function takeDuty(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const { store, event, slot } = await jobIn(id, await request.formData());
	if (event.past) return fail(409, { message: t.duties.past });
	if (!slot) return fail(404, { message: t.duties.gone });
	try {
		const result = await store.take(slot.id, me);
		if (result !== 'taken') return fail(409, { message: t.duties.problems[result] });
	} catch (cause) {
		return failed('Taking a duty', cause);
	}
	return { saved: t.duties.taken };
}

/** Gives the place back. */
export async function leaveDuty(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const { store, event, slot } = await jobIn(id, await request.formData());
	if (event.past) return fail(409, { message: t.duties.past });
	if (!slot) return fail(404, { message: t.duties.gone });
	try {
		await store.leave(slot.id, me.email);
	} catch (cause) {
		return failed('Leaving a duty', cause);
	}
	return { saved: t.duties.left };
}

/** Offers the place to others, or takes the offer back. */
export async function offerDuty(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const data = await request.formData();
	const { store, event, slot } = await jobIn(id, data);
	if (event.past) return fail(409, { message: t.duties.past });
	if (!slot) return fail(404, { message: t.duties.gone });
	const offered = data.get('offered') === '1';
	try {
		if (!(await store.offer(slot.id, me.email, offered))) return fail(409, { message: t.duties.gone });
	} catch (cause) {
		return failed('Handing a duty on', cause);
	}
	return { saved: offered ? t.duties.offeredDone : t.duties.unoffered };
}

/** Takes over a place someone offered. */
export async function takeOverDuty(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const data = await request.formData();
	const { store, event, slot } = await jobIn(id, data);
	if (event.past) return fail(409, { message: t.duties.past });
	if (!slot) return fail(404, { message: t.duties.gone });
	const from = normalizeEmail(String(data.get('from') ?? ''));
	try {
		const before = (await store.takesOf(slot.eventId)).find((take) => take.slotId === slot.id && take.email === from);
		const result = await store.takeOver(slot.id, from, me);
		if (result !== 'taken') return fail(409, { message: t.duties.problems[result === 'gone' ? 'not-offered' : result] });
		return { saved: t.duties.tookOver(before?.name ?? from) };
	} catch (cause) {
		return failed('Taking over a duty', cause);
	}
}

/** A lift offered or asked for. */
export async function addRide(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const { store, event } = await dateOf(id);
	if (event.past) return fail(409, { message: t.duties.past });
	const checked = rideFromForm(await request.formData());
	if ('problem' in checked) return fail(400, { message: t.duties.problems[checked.problem], ride: true });
	try {
		await store.addRide({ ...checked.values, ...me, eventId: event.id, eventDay: event.day, eventTitle: event.title });
	} catch (cause) {
		return failed('Adding a ride', cause);
	}
	return { saved: t.duties.rideAdded };
}

/** Takes one's own lift off again. */
export async function removeRide(locals: App.Locals, id: string, request: Request) {
	const me = await dutyPerson(locals);
	if (!me) error(403, t.messages.noRight);
	const { store } = await dateOf(id);
	try {
		if (!(await store.removeRide(String((await request.formData()).get('ride') ?? ''), me.email))) return fail(404, { message: t.duties.gone });
	} catch (cause) {
		return failed('Deleting a ride', cause);
	}
	return { saved: t.duties.rideRemoved };
}
