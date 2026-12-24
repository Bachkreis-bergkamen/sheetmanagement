import { fail } from '@sveltejs/kit';
import { normalizeEmail } from '#lib/access/access.ts';
import { jobFromForm, jobsOf, placesOf } from '#lib/duties/duties.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { DUTY_RIGHT, helpers } from '#lib/server/duties.ts';
import { getAccessList } from '#lib/server/repertoire.ts';
import * as t from '#lib/i18n/texts.ts';
import { dateOf, failed, jobIn } from './date.ts';

/** What only those who set up the Dienste may do. */

/** A new job for the date. */
export async function addDuty(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const { store, event } = await dateOf(id);
	const data = await request.formData();
	const checked = jobFromForm(data);
	if ('problem' in checked) return fail(400, { message: t.duties.problems[checked.problem], values: Object.fromEntries([...data.entries()].map(([key, value]) => [key, String(value)])) });
	try {
		await store.addSlot({ ...checked.values, eventId: event.id, eventDay: event.day, eventTitle: event.title });
	} catch (cause) {
		return failed('Adding a duty', cause);
	}
	return { saved: t.duties.added };
}

/** Changes a job. */
export async function updateDuty(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const data = await request.formData();
	const { store, slot } = await jobIn(id, data);
	if (!slot) return fail(404, { message: t.duties.gone });
	const checked = jobFromForm(data);
	if ('problem' in checked) return fail(400, { message: t.duties.problems[checked.problem], slot: slot.id });
	try {
		const { on } = placesOf(slot, await store.takesOf(slot.eventId));
		// Fewer places than people on it: someone has to be taken off first, by name.
		if (checked.values.needed < on.length) return fail(409, { message: t.duties.tooFew(on.length), slot: slot.id });
		await store.updateSlot(slot.id, checked.values);
	} catch (cause) {
		return failed('Changing a duty', cause);
	}
	return { saved: t.duties.saved };
}

/** Deletes a job with the people on it. */
export async function removeDuty(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const { store, slot } = await jobIn(id, await request.formData());
	if (!slot) return fail(404, { message: t.duties.gone });
	try {
		await store.removeSlot(slot.id);
	} catch (cause) {
		return failed('Deleting a duty', cause);
	}
	return { saved: t.duties.removed };
}

/** Puts someone on a job. */
export async function assignDuty(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const data = await request.formData();
	const { store, slot } = await jobIn(id, data);
	if (!slot) return fail(404, { message: t.duties.gone });
	const email = normalizeEmail(String(data.get('email') ?? ''));
	const person = helpers(await getAccessList().catch(() => null), { parents: true }).find((one) => one.email === email);
	if (!person) return fail(400, { message: t.duties.problems['who-missing'] });
	try {
		const by = normalizeEmail(locals.access.user?.email ?? '');
		const result = await store.take(slot.id, { ...person, ...(by && by !== person.email ? { by } : {}) });
		if (result !== 'taken') return fail(409, { message: t.duties.problems[result] });
	} catch (cause) {
		return failed('Putting someone on a duty', cause);
	}
	return { saved: t.duties.assigned(person.name) };
}

/** Takes someone off a job. */
export async function unassignDuty(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const data = await request.formData();
	const { store, slot } = await jobIn(id, data);
	if (!slot) return fail(404, { message: t.duties.gone });
	const email = normalizeEmail(String(data.get('email') ?? ''));
	const on = (await store.takesOf(slot.eventId)).find((take) => take.slotId === slot.id && take.email === email);
	try {
		await store.leave(slot.id, email);
	} catch (cause) {
		return failed('Taking someone off a duty', cause);
	}
	return { saved: t.duties.unassigned(on?.name ?? email) };
}

/** Asks for a reminder to those without a job here. */
export async function nudgeHelpers(locals: App.Locals, id: string) {
	requireRight(locals, DUTY_RIGHT);
	const { store, event } = await dateOf(id);
	if (event.past) return fail(409, { message: t.duties.past });
	try {
		await store.nudge(event.id, normalizeEmail(locals.access.user?.email ?? ''));
	} catch (cause) {
		return failed('Asking for a duty reminder', cause);
	}
	return { saved: t.duties.nudged };
}

/** Adds the jobs of a template. */
export async function useTemplate(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const { store, event } = await dateOf(id);
	const wanted = String((await request.formData()).get('template') ?? '');
	try {
		const template = (await store.templates()).find((one) => one.id === wanted);
		if (!template) return fail(404, { message: t.duties.problems['no-template'] });
		// In the template's order, one after the other, so they keep it on the page.
		const start = Date.now();
		for (const [i, job] of template.jobs.entries()) {
			await store.addSlot({ ...job, eventId: event.id, eventDay: event.day, eventTitle: event.title }, new Date(start + i).toISOString());
		}
		return { saved: t.duties.used(template.jobs.length) };
	} catch (cause) {
		return failed('Using a duty template', cause);
	}
}

/** Keeps the date's jobs as a template. */
export async function saveTemplate(locals: App.Locals, id: string, request: Request) {
	requireRight(locals, DUTY_RIGHT);
	const { store, event } = await dateOf(id);
	const name = String((await request.formData()).get('name') ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
	if (!name) return fail(400, { message: t.duties.problems['template-name'] });
	try {
		const slots = await store.slotsOf(event.id);
		if (!slots.length) return fail(400, { message: t.duties.problems['no-jobs'] });
		await store.saveTemplate(name, jobsOf(slots));
	} catch (cause) {
		return failed('Saving a duty template', cause);
	}
	return { saved: t.duties.templateSaved(name) };
}
