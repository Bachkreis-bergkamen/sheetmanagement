import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { MemoryDutyStore } from '#lib/server/duties-store.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

/** The Dienste of a date (/kalender/[id]/dienste, #483): who may take, hand on and set up jobs. */

const state = { store: new MemoryDutyStore(), past: false, inCalendar: true };
const people = [
	{ email: 'mia@x.org', name: 'Mia', status: 'aktiv', children: [] },
	{ email: 'ben@x.org', name: 'Ben', status: 'aktiv', children: [] },
	{ email: 'ines@x.org', name: 'Ines', status: 'inaktiv', children: [] }
];
vi.hoisted(() => Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } }));
vi.mock('#lib/server/env.ts', () => ({ features: () => ({ duties: true }), isDemo: () => false }));
vi.mock('#lib/server/members.ts', () => ({ today: () => '2027-01-10' }));
vi.mock('#lib/server/feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => state.store }));
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => ({ members: people, membersByEmail: new Map(people.map((one) => [one.email, one])) }) }));
vi.mock('#lib/server/auth/index.ts', async () => {
	const { error } = await import('@sveltejs/kit');
	return { requireRight: (locals: App.Locals, right: Right) => void (locals.access.rights.has(right) || error(403, 'no right')) };
});
vi.mock('#lib/server/library.ts', () => ({
	getLibrary: async () => ({
		schedule: {
			ok: true,
			byId: new Map(state.inCalendar ? [['c1', { id: 'c1', displayTitle: 'Konzert', start: '2027-04-01T19:00:00+02:00', end: '2027-04-01T21:00:00+02:00', allDay: false, date: { long: '1. April 2027' }, past: state.past }]] : [])
		}
	})
}));

const { addRide, leaveDuty, offerDuty, removeRide, takeDuty, takeOverDuty } = await import('./own.ts');
const { addDuty, assignDuty, removeDuty, saveTemplate, updateDuty, useTemplate } = await import('./manage.ts');
const { dutiesView } = await import('./view.ts');

const as = (email: string, ...rights: Right[]) => ({ auth: 'on', access: { user: { email, name: email }, member: true, rights: new Set(rights) } }) as unknown as App.Locals;
const mia = as('mia@x.org');
const ben = as('ben@x.org');
const vera = as('vera@x.org', 'dienste.verwalten');
const stranger = { auth: 'on', access: { user: null, member: false, rights: new Set() } } as unknown as App.Locals;
const post = (fields: FormFields = {}) => new Request('http://app/', { method: 'POST', body: formData(fields) });
const on = async () => (await state.store.takesOf('c1')).map((take) => take.email);
let slot = '';

beforeEach(async () => {
	Object.assign(state, { store: new MemoryDutyStore(), past: false, inCalendar: true });
	slot = (await state.store.addSlot({ task: 'Kasse', needed: 1, eventId: 'c1', eventDay: '2027-04-01', eventTitle: 'Konzert' })).id;
});

describe('taking a job', () => {
	it('works while there is a place', async () => {
		expect(await takeDuty(mia, 'c1', post({ slot }))).toEqual({ saved: t.duties.taken });
		expect(await takeDuty(ben, 'c1', post({ slot }))).toMatchObject({ status: 409 });
		expect(await on()).toEqual(['mia@x.org']);
	});

	it('is refused once the date is over, for a job of another date, and for strangers', async () => {
		const other = await state.store.addSlot({ task: 'Kuchen', needed: 1, eventId: 'c2', eventDay: '2027-05-01', eventTitle: 'Anderes' });
		expect(await takeDuty(mia, 'c1', post({ slot: other.id }))).toMatchObject({ status: 404 });
		await expect(takeDuty(stranger, 'c1', post({ slot }))).rejects.toMatchObject({ status: 403 });
		state.past = true;
		expect(await takeDuty(mia, 'c1', post({ slot }))).toMatchObject({ status: 409, data: { message: t.duties.past } });
	});

	it('can be handed on only once it is offered', async () => {
		await takeDuty(mia, 'c1', post({ slot }));
		expect(await takeOverDuty(ben, 'c1', post({ slot, from: 'mia@x.org' }))).toMatchObject({ status: 409 });
		await offerDuty(mia, 'c1', post({ slot, offered: '1' }));
		expect(await takeOverDuty(ben, 'c1', post({ slot, from: 'MIA@x.org' }))).toEqual({ saved: t.duties.tookOver('Mia') });
		expect(await on()).toEqual(['ben@x.org']);
		await leaveDuty(ben, 'c1', post({ slot }));
		expect(await on()).toEqual([]);
	});
});

describe('setting jobs up', () => {
	it('is for those with the right', async () => {
		for (const attempt of [addDuty, updateDuty, removeDuty, assignDuty, useTemplate, saveTemplate]) {
			await expect(attempt(mia, 'c1', post({ slot }))).rejects.toMatchObject({ status: 403 });
		}
		expect(await state.store.slotsOf('c1')).toHaveLength(1);
	});

	it('puts down only people who help, not inactive members or unknown addresses', async () => {
		expect(await assignDuty(vera, 'c1', post({ slot, email: 'ines@x.org' }))).toMatchObject({ status: 400 });
		expect(await assignDuty(vera, 'c1', post({ slot, email: 'wer@x.org' }))).toMatchObject({ status: 400 });
		expect(await assignDuty(vera, 'c1', post({ slot, email: 'mia@x.org' }))).toEqual({ saved: t.duties.assigned('Mia') });
	});

	it("doesn't cut places below the people on the job", async () => {
		await updateDuty(vera, 'c1', post({ slot, task: 'Kasse', needed: '2' }));
		await takeDuty(mia, 'c1', post({ slot }));
		await takeDuty(ben, 'c1', post({ slot }));
		expect(await updateDuty(vera, 'c1', post({ slot, task: 'Kasse', needed: '1' }))).toMatchObject({ status: 409, data: { message: t.duties.tooFew(2) } });
		expect((await state.store.slot(slot))?.needed).toBe(2);
	});

	it('keeps the jobs as a template and brings them back', async () => {
		expect(await saveTemplate(vera, 'c1', post({ name: ' Konzert  groß ' }))).toEqual({ saved: t.duties.templateSaved('Konzert groß') });
		const [template] = await state.store.templates();
		await removeDuty(vera, 'c1', post({ slot }));
		expect(await saveTemplate(vera, 'c1', post({ name: 'Leer' }))).toMatchObject({ status: 400 });
		await useTemplate(vera, 'c1', post({ template: template.id }));
		expect((await state.store.slotsOf('c1')).map((one) => one.task)).toEqual(['Kasse']);
		expect(await useTemplate(vera, 'c1', post({ template: 'weg' }))).toMatchObject({ status: 404 });
	});
});

describe('the page', () => {
	it('shows names for managing only to those who manage', async () => {
		await takeDuty(mia, 'c1', post({ slot }));
		const member = await dutiesView(mia, 'c1');
		expect(member).toMatchObject({ manage: false, people: [], canTake: true, nudge: null });
		expect(member.slots[0]).toMatchObject({ task: 'Kasse', mine: true, free: 0 });
		expect((await dutiesView(vera, 'c1')).people.map((one) => one.name)).toEqual(['Ben', 'Mia']);
	});

	it('still opens for a date that left the calendar, as long as it has jobs', async () => {
		state.inCalendar = false;
		expect((await dutiesView(mia, 'c1')).event).toMatchObject({ title: 'Konzert', past: false });
		await expect(dutiesView(mia, 'c9')).rejects.toMatchObject({ status: 404 });
	});
});

describe('lifts', () => {
	it('are deleted only by whoever added them', async () => {
		expect(await addRide(mia, 'c1', post({ kind: 'offer', from: 'Unna', seats: '3' }))).toEqual({ saved: t.duties.rideAdded });
		const [ride] = await state.store.ridesOf('c1');
		expect(await removeRide(ben, 'c1', post({ ride: ride.id }))).toMatchObject({ status: 404 });
		expect(await removeRide(mia, 'c1', post({ ride: ride.id }))).toEqual({ saved: t.duties.rideRemoved });
	});
});
