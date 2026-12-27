import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import { localD1 } from '#lib/server/db/local-d1.ts';
import { SqlTripStore } from '#lib/server/trips-store.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';
import type { NewTrip } from '#lib/trips/trips.ts';

/** Rooms, vehicles, payments and the packing list of a trip (#334, step 3): what several people save at once all stays. */

const state = { store: new SqlTripStore(localD1()) };
vi.mock('#lib/server/env.ts', () => ({ features: () => ({}), isDemo: () => false, appEnv: () => ({}), runInBackground: () => {} }));
vi.mock('#lib/server/errors.ts', () => ({ recordError: async () => {} }));
vi.mock('#lib/server/repertoire.ts', () => ({ getAccessList: async () => null }));
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => ({ schedule: { ok: false } }) }));
vi.mock('#lib/server/feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => state.store }));
vi.hoisted(() => Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } }));

const rooms = (await import('../../routes/fahrten/[id]/unterkunft/+page.server.ts')).actions;
const transport = (await import('../../routes/fahrten/[id]/transport/+page.server.ts')).actions;
const costs = (await import('../../routes/fahrten/[id]/kosten/+page.server.ts')).actions;
const packing = (await import('../../routes/fahrten/[id]/packliste/+page.server.ts')).actions;

const weekend: NewTrip = { title: 'Probenwochenende', kind: 'probenfahrt', firstDay: '2027-03-05', lastDay: '2027-03-07', orchestras: [], organisers: [], stops: [], lists: [], questions: [] };
const VEHICLES = [
	{ id: 'v1', name: 'Bus', kind: 'bus' as const, seats: 50, legs: ['hin' as const, 'rueck' as const], pickups: [] },
	{ id: 'v2', name: 'Auto', kind: 'auto' as const, seats: 4, legs: ['hin' as const], pickups: [] }
];
let id = '';
const VERA: Right[] = ['fahrten.bearbeiten'];

function event(fields: FormFields, email = 'vera@x.org', rights = VERA): never {
	const url = new URL(`http://app/fahrten/${id}`);
	return {
		url,
		params: { id },
		request: new Request(url, { method: 'POST', body: formData(fields) }),
		locals: { auth: 'on', access: { user: { email, name: email }, member: true, rights: new Set(rights) } }
	} as never;
}
const of = async (email: string) => (await state.store.arrangements(id)).find((one) => one.email === email);
const trip = async () => (await state.store.get(id))!;

beforeEach(async () => {
	state.store = new SqlTripStore(localD1());
	id = (await state.store.create(weekend, 'vera@x.org')).id;
	for (const email of ['mia@x.org', 'ben@x.org']) await state.store.saveParticipant({ tripId: id, email, name: email, roles: ['musiker'], status: 'angemeldet', signedUpAt: '1' });
	await state.store.setOrganising(id, { rooms: [{ id: 'r1', kind: 'zimmer', name: 'Zimmer 1', beds: 4 }], vehicles: VEHICLES, fee: 9000, packing: [{ id: 'k1', text: 'Noten' }, { id: 'k2', text: 'Pult' }] });
});

describe('two at the same moment', () => {
	it('keeps both rooms two organisers add', async () => {
		await Promise.all([rooms.save(event({ name: 'Zimmer 2', beds: '2' })), rooms.save(event({ name: 'Zimmer 3', beds: '3' }))]);
		expect((await trip()).rooms?.map((room) => room.name).sort()).toEqual(['Zimmer 1', 'Zimmer 2', 'Zimmer 3']);
	});

	it('keeps the payment, the room and the ticks of one person', async () => {
		await Promise.all([
			packing.tick(event({ item: 'k1', packed: 'on' }, 'mia@x.org', [])),
			packing.tick(event({ item: 'k2', packed: 'on' }, 'mia@x.org', [])),
			packing.tick(event({ item: 'gone', packed: 'on' }, 'mia@x.org', [])),
			rooms.assign(event({ unit: 'r1', email: 'mia@x.org' })),
			costs.pay(event({ email: 'mia@x.org', choice: 'normal', paid: 'on', paidOn: '2027-02-01' }))
		]);
		const mia = await of('mia@x.org');
		expect(mia).toMatchObject({ room: 'r1', paidOn: '2027-02-01' });
		expect(mia?.packed?.sort()).toEqual(['k1', 'k2']);
	});
});

describe('seats and beds', () => {
	it('puts everyone without a seat into the bus, both ways, and leaves the others where they are', async () => {
		await state.store.changeArrangements(id, [{ email: 'ben@x.org', change: { rides: { hin: 'v2' }, packed: ['k1'] } }]);
		await transport.everyone(event({ unit: 'v1', leg: 'hin' }));
		expect((await of('mia@x.org'))?.rides).toEqual({ hin: 'v1', rueck: 'v1' });
		expect(await of('ben@x.org')).toMatchObject({ rides: { hin: 'v2' }, packed: ['k1'] });
	});

	it('frees the seats of a vehicle that is deleted, and the beds of a room', async () => {
		await state.store.changeArrangements(id, [
			{ email: 'mia@x.org', change: { room: 'r1', rides: { hin: 'v2', rueck: 'v1' }, paidOn: '2027-02-01' } },
			{ email: 'ben@x.org', change: { rides: { hin: 'v1' } } }
		]);
		await transport.remove(event({ id: 'v2' }));
		await rooms.remove(event({ id: 'r1' }));
		expect(await of('mia@x.org')).toEqual({ tripId: id, email: 'mia@x.org', rides: { rueck: 'v1' }, paidOn: '2027-02-01' });
		expect((await of('ben@x.org'))?.rides).toEqual({ hin: 'v1' });
		expect((await trip()).vehicles?.map((vehicle) => vehicle.id)).toEqual(['v1']);
	});

	it('is for organisers only', async () => {
		await expect(rooms.save(event({ name: 'Z', beds: '2' }, 'mia@x.org', []))).rejects.toMatchObject({ status: 404 });
		await expect(packing.items(event({ items: 'Hut' }, 'mia@x.org', []))).rejects.toMatchObject({ status: 403 });
	});
});
