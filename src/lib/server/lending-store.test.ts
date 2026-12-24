import { expect, it } from 'vitest';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryLendingStore, SqlLendingStore } from './lending-store.ts';

const by = 'vera@example.org';

describeStore('lending', { sql: (db) => new SqlLendingStore(db), memory: () => new MemoryLendingStore() }, (make) => {
	it('keeps instruments with their details and changes them', async () => {
		const store = make();
		const violin = await store.addInstrument({ kind: 'Violine', size: '3/4', serial: 'BK-V-07', accessories: 'Koffer, Bogen', status: 'available' }, '2026-11-01T10:00:00Z');
		expect(await store.instrument(violin.id)).toEqual({ id: violin.id, kind: 'Violine', size: '3/4', serial: 'BK-V-07', accessories: 'Koffer, Bogen', status: 'available', createdAt: '2026-11-01T10:00:00Z' });
		await store.updateInstrument(violin.id, { kind: 'Violine', size: '3/4', notes: 'Steg neu', status: 'repair' });
		expect(await store.instrument(violin.id)).toEqual({ id: violin.id, kind: 'Violine', size: '3/4', notes: 'Steg neu', status: 'repair', createdAt: '2026-11-01T10:00:00Z' });
		expect((await store.instruments()).map((i) => i.id)).toEqual([violin.id]);
	});

	it('lends an available instrument once, and again only after it is back', async () => {
		const store = make();
		const cello = await store.addInstrument({ kind: 'Violoncello', status: 'available' });
		const loan = await store.lend({ instrumentId: cello.id, email: 'mia@example.org', name: 'Mia Beispiel', from: '2026-09-01', due: '2027-07-15', handover: 'Neue Saiten', by });
		expect(loan).toMatchObject({ instrumentId: cello.id, email: 'mia@example.org', from: '2026-09-01', due: '2027-07-15', handover: 'Neue Saiten', by });
		expect(loan).not.toHaveProperty('returned');
		// Out already: a second loan is refused.
		expect(await store.lend({ instrumentId: cello.id, email: 'paul@example.org', name: 'Paul Probe', from: '2026-09-02', by })).toBeNull();

		expect(await store.giveBack(loan!.id, '2027-07-10', 'Kratzer am Boden')).toBe(true);
		expect(await store.giveBack(loan!.id, '2027-07-11')).toBe(false);
		const again = await store.lend({ instrumentId: cello.id, email: 'paul@example.org', name: 'Paul Probe', from: '2027-09-01', by });
		expect(again).not.toBeNull();

		const all = await store.loans();
		expect(all.map((one) => [one.email, one.returned ?? null, one.returnNote ?? null])).toEqual([
			['paul@example.org', null, null],
			['mia@example.org', '2027-07-10', 'Kratzer am Boden']
		]);
		expect((await store.loansOf('mia@example.org')).map((one) => one.id)).toEqual([loan!.id]);
	});

	it('keeps repairs and checks, and when the next check is due (#296)', async () => {
		const store = make();
		const violin = await store.addInstrument({ kind: 'Violine', maker: 'Gliga', status: 'available' });
		const checkDue = async () => (await store.instrument(violin.id))?.checkDue;
		await store.addService({ instrumentId: violin.id, kind: 'check', day: '2026-01-10', what: 'Durchgesehen', by }, '2027-01-10');
		expect(await checkDue()).toBe('2027-01-10');
		const repair = await store.addService({ instrumentId: violin.id, kind: 'repair', day: '2026-05-02', what: 'Steg', workshop: 'Geigenbau', cents: 6500, by });
		// A repair in between leaves the yearly check where it is; the check itself settles it.
		expect(await checkDue()).toBe('2027-01-10');
		expect((await store.services(violin.id)).map((entry) => [entry.kind, entry.day, entry.workshop, entry.cents])).toEqual([
			['repair', '2026-05-02', 'Geigenbau', 6500],
			['check', '2026-01-10', undefined, undefined]
		]);
		await store.addService({ instrumentId: violin.id, kind: 'check', day: '2027-01-08', what: 'Durchgesehen', by });
		expect(await store.instrument(violin.id)).toMatchObject({ kind: 'Violine', maker: 'Gliga' });
		expect(await checkDue()).toBeUndefined();
		// With entries it stays on record; an entry goes only from its own instrument.
		expect(await store.removeInstrument(violin.id)).toBe(false);
		await store.removeService(repair.id, 'other');
		expect(await store.services(violin.id)).toHaveLength(3);
		await store.removeService(repair.id, violin.id);
		expect(await store.services(violin.id)).toHaveLength(2);
	});

	it('lets only the borrower confirm, and keeps the first day', async () => {
		const store = make();
		const viola = await store.addInstrument({ kind: 'Viola', status: 'available' });
		const loan = (await store.lend({ instrumentId: viola.id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', handover: 'Neue Saiten', by }))!;
		expect(await store.confirm(loan.id, 'paul@example.org', '2026-09-02')).toBe(false);
		expect(await store.confirm(loan.id, 'mia@example.org', '2026-09-02')).toBe(true);
		expect(await store.confirm(loan.id, 'mia@example.org', '2026-09-09')).toBe(true);
		expect((await store.loans())[0]).toMatchObject({ confirmed: '2026-09-02', handover: 'Neue Saiten' });
		await store.giveBack(loan.id, '2027-07-01');
		expect((await store.loans())[0].confirmed).toBe('2026-09-02');
		expect(await store.confirm(loan.id, 'mia@example.org', '2027-07-02')).toBe(false);
	});

	it('changes the return date while it is out', async () => {
		const store = make();
		const horn = await store.addInstrument({ kind: 'Horn', status: 'available' });
		const loan = (await store.lend({ instrumentId: horn.id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', due: '2026-12-01', by }))!;
		expect(await store.setDue(loan.id, '2027-07-15')).toBe(true);
		expect((await store.loans())[0].due).toBe('2027-07-15');
		expect(await store.setDue(loan.id, undefined)).toBe(true);
		expect((await store.loans())[0]).not.toHaveProperty('due');
		await store.giveBack(loan.id, '2027-01-10');
		expect(await store.setDue(loan.id, '2027-07-15')).toBe(false);
		expect(await store.setDue('nope', '2027-07-15')).toBe(false);
	});

	it('keeps the borrower’s wish until it is answered (#549)', async () => {
		const store = make();
		const horn = await store.addInstrument({ kind: 'Horn', status: 'available' });
		const loan = (await store.lend({ instrumentId: horn.id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', due: '2026-12-01', handover: 'Delle', by }))!;
		const wish = { due: '2027-07-15', note: 'Konzert', at: '2026-11-20T10:00:00Z' };
		// Only whoever has it can ask.
		expect(await store.setWish(loan.id, 'paul@example.org', wish)).toBe(false);
		expect(await store.setWish(loan.id, 'mia@example.org', wish)).toBe(true);
		expect((await store.loans())[0]).toMatchObject({ due: '2026-12-01', handover: 'Delle', wish });

		// An answer to another date than the one asked for now changes nothing.
		expect(await store.declineWish(loan.id, { due: '2027-01-01' })).toBe(false);
		expect(await store.declineWish(loan.id, { due: '2027-07-15', note: 'Schon versprochen' })).toBe(true);
		const declined = (await store.loans())[0];
		expect(declined.declined).toEqual({ due: '2027-07-15', note: 'Schon versprochen' });
		expect(declined).not.toHaveProperty('wish');

		// Asking again forgets the refusal, and a new date answers the wish.
		await store.setWish(loan.id, 'mia@example.org', { due: '2027-03-01', at: '2026-11-21T10:00:00Z' });
		expect((await store.loans())[0]).not.toHaveProperty('declined');
		expect(await store.setDue(loan.id, '2027-03-01')).toBe(true);
		const agreed = (await store.loans())[0];
		expect(agreed).toMatchObject({ due: '2027-03-01', handover: 'Delle', by });
		expect(agreed).not.toHaveProperty('wish');
	});

	it('drops the wish with the return, and with a deleted member', async () => {
		const store = make();
		const wish = { due: '2027-07-15', note: 'privat', at: '2026-11-20T10:00:00Z' };
		const lend = async (kind: string) => {
			const instrument = await store.addInstrument({ kind, status: 'available' });
			const loan = (await store.lend({ instrumentId: instrument.id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', due: '2026-12-01', by }))!;
			await store.setWish(loan.id, 'mia@example.org', wish);
			return loan;
		};
		const back = await lend('Horn');
		await store.giveBack(back.id, '2026-11-25', 'Ok');
		expect(await store.setWish(back.id, 'mia@example.org', wish)).toBe(false);
		await lend('Oboe');
		await store.forget('mia@example.org', { email: 'geloescht-1@invalid', name: 'Ehemaliges Mitglied' });
		for (const loan of await store.loans()) expect(loan).not.toHaveProperty('wish');
	});

	it('keeps photos of the condition, and the instrument with them (#296)', async () => {
		const store = make();
		const violin = await store.addInstrument({ kind: 'Violine', status: 'available' });
		const shot = { instrumentId: violin.id, width: 1600, height: 1200, bytes: 300_000, by };
		const before = await store.addPhoto({ ...shot, day: '2026-09-01', note: 'Vor der Ausgabe' });
		const after = await store.addPhoto({ ...shot, day: '2027-07-10' });
		expect((await store.photos(violin.id)).map((photo) => photo.id)).toEqual([after.id, before.id]);
		expect(await store.photo(before.id)).toEqual({ ...shot, id: before.id, day: '2026-09-01', note: 'Vor der Ausgabe', createdAt: before.createdAt });
		expect(await store.photoBytes()).toBe(600_000);
		expect(await store.removeInstrument(violin.id)).toBe(false);
		await store.removePhoto(before.id);
		await store.removePhoto(after.id);
		expect(await store.photo(before.id)).toBeNull();
		expect(await store.photoBytes()).toBe(0);
		expect(await store.removeInstrument(violin.id)).toBe(true);
	});

	it('lends nothing in repair, retired or unknown', async () => {
		const store = make();
		const clarinet = await store.addInstrument({ kind: 'Klarinette', status: 'repair' });
		const old = await store.addInstrument({ kind: 'Flöte', status: 'retired' });
		for (const id of [clarinet.id, old.id, 'nope']) expect(await store.lend({ instrumentId: id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', by })).toBeNull();
		expect(await store.loans()).toEqual([]);
	});

	it('deletes only an instrument that was never lent out', async () => {
		const store = make();
		const lent = await store.addInstrument({ kind: 'Viola', status: 'available' });
		const unused = await store.addInstrument({ kind: 'Viola', status: 'available' });
		await store.lend({ instrumentId: lent.id, email: 'mia@example.org', name: 'Mia', from: '2026-09-01', by });
		expect(await store.removeInstrument(lent.id)).toBe(false);
		expect(await store.removeInstrument(unused.id)).toBe(true);
		expect((await store.instruments()).map((i) => i.id)).toEqual([lent.id]);
	});

	it('keeps the loans of a deleted member under a pseudonym', async () => {
		const store = make();
		const violin = await store.addInstrument({ kind: 'Violine', status: 'available' });
		await store.lend({ instrumentId: violin.id, email: 'mia@example.org', name: 'Mia Beispiel', from: '2026-09-01', by });
		expect(await store.countBy('mia@example.org')).toBe(1);
		await store.forget('mia@example.org', { email: 'geloescht-1@invalid', name: 'Ehemaliges Mitglied' });
		expect(await store.countBy('mia@example.org')).toBe(0);
		expect((await store.loans()).map((loan) => [loan.email, loan.name])).toEqual([['geloescht-1@invalid', 'Ehemaliges Mitglied']]);
	});
});
