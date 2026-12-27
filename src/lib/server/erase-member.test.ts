import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { LAYOUT, readTable, type TabKey } from '#lib/repertoire/sheet.ts';
import { memoryStore } from './db/memory.ts';
import { MemoryLendingStore } from './lending-store.ts';
import { MemoryPracticeListStore } from './practice-list-store.ts';
import { MemoryRehearsalAskStore } from './rehearsal-asks-store.ts';

/**
 * "Mitglied löschen" (#158) as a whole: the app's own data on the memory store the demo uses,
 * the sheet faked. What #lib/access/erase.ts plans for each tab is tested there.
 */

let store = memoryStore();
let lending = new MemoryLendingStore();
let practiceList = new MemoryPracticeListStore();
let asks = new MemoryRehearsalAskStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./lending.ts', () => ({ lendingStore: async () => lending }));
vi.mock('./polls.ts', () => ({ pollStore: () => null }));
vi.mock('./trips.ts', () => ({ tripStore: () => null }));
vi.mock('./practice-list.ts', () => ({ practiceListStore: async () => practiceList }));
vi.mock('./rehearsal-asks.ts', () => ({ rehearsalAskStore: async () => asks }));
vi.mock('./audience.ts', () => ({ audienceStore: async () => null }));
vi.mock('./newcomers.ts', () => ({ newcomerStore: async () => null }));
vi.mock('./album.ts', () => ({ albumStore: async () => null }));
vi.mock('./buddies.ts', () => ({ buddiesOf: async () => ({ offers: false, pairs: [] }), buddyStore: async () => null }));
vi.mock('./takes.ts', () => ({ takesBy: async () => [], forgetTakes: async () => {} }));
vi.mock('./offers.ts', () => ({ offersBy: async () => [], forgetOffers: async () => {} }));
vi.mock('./duties.ts', () => ({ dutyStore: async () => null }));
vi.mock('./kummer.ts', () => ({ kummerStore: () => null, authorKey: async () => null }));
const forgetInSwitch = vi.fn(async (_email: string) => {});
vi.mock('./admin/orchestra-switch.ts', () => ({ forgetInSwitch: (email: string) => forgetInSwitch(email) }));
const forgetInviter = vi.fn(async (_email: string) => {});
vi.mock('./auth/invites.ts', () => ({ forgetInviter: (email: string) => forgetInviter(email) }));

/** The sheet: one table per tab, rows as column key → value; tabs not given don't exist. */
let sheet: Partial<Record<TabKey, Record<string, string>[]>> = {};
const tableOf = (key: TabKey) => {
	const columns = LAYOUT[key].columns as Record<string, string>;
	const keys = Object.keys(columns);
	return readTable([Object.values(columns), ...(sheet[key] ?? []).map((row) => keys.map((k) => row[k] ?? ''))], columns);
};
const writes: string[] = [];
const deleteRows = vi.fn(async (key: TabKey, _table: unknown, rows: number[]) => void writes.push(`sheet ${key}: delete rows ${rows.join(', ')}`));
const updateRecords = vi.fn(async (key: TabKey, _table: unknown, records: { row: number; values: Record<string, string> }[]) => {
	if (records.length) writes.push(`sheet ${key}: update rows ${records.map((r) => r.row).join(', ')}`);
});
vi.mock('./sheet-writes.ts', () => {
	class SheetLayoutError extends Error {}
	return {
		SheetLayoutError,
		readTab: async (key: TabKey) => {
			if (!sheet[key]) throw new SheetLayoutError(key);
			return tableOf(key);
		},
		deleteRows: (...args: Parameters<typeof deleteRows>) => deleteRows(...args),
		updateRecords: (...args: Parameters<typeof updateRecords>) => updateRecords(...args)
	};
});
vi.mock('./repertoire.ts', async () => {
	const { buildAccessList } = await import('#lib/access/access.ts');
	return {
		getAccessList: async () =>
			buildAccessList({
				members: [
					['E-Mail', 'Name', 'Weitere Adressen'],
					['mia@example.org', 'Mia Beispiel', 'mia.privat@example.org'],
					['ben@example.org', 'Ben', '']
				]
			})
	};
});

const { eraseMember, previewErase } = await import('./erase.ts');

const MIA = 'mia@example.org';
const BEN = 'ben@example.org';

/** What the app keeps about someone, the same for Mia and Ben, so only Mia's may go. */
async function keepsAbout(email: string) {
	await store.savePush({ endpoint: `https://push/${email}`, email, p256dh: 'key', auth: 'secret' });
	await store.saveAccount({ email, passwordHash: 'hash', stamp: 's1' });
	await store.setTour(email, 'done');
	await store.setMailOptOut(email, true);
	await store.addPractice(email, '2026-12-01', 600, 3600);
	await practiceList.set(email, 'egmont', true);
	await asks.save({ email, concertId: 'k1', pieceId: 'egmont', passage: 'ab Takt 40', askedAt: '2026-12-01' });
	await store.saveGrant({ id: `grant-${email}`, email, client: 'Claude', redirectHost: 'claude.ai', scope: 'read', refreshHash: 'h' });
	const violin = await lending.addInstrument({ kind: 'Violine', status: 'available' });
	await lending.lend({ instrumentId: violin.id, email, name: email, from: '2026-09-01', by: 'vera@example.org' });
}

beforeEach(async () => {
	store = memoryStore();
	lending = new MemoryLendingStore();
	practiceList = new MemoryPracticeListStore();
	asks = new MemoryRehearsalAskStore();
	sheet = {
		members: [
			{ email: 'Mia@Example.org', name: 'Mia Beispiel' },
			{ email: BEN, name: 'Ben' }
		],
		signups: [
			{ event: 'Herbstkonzert', who: MIA, name: 'Mia Beispiel', answer: 'ja', comment: 'komme später' },
			{ event: 'Herbstkonzert', who: BEN, name: 'Ben', answer: 'ja' }
		],
		partAssignments: [
			{ who: MIA, part: 'Geige I', piece: 'Egmont' },
			{ who: BEN, part: 'Cello', piece: 'Egmont', by: 'Mia Beispiel' }
		]
	};
	writes.length = 0;
	deleteRows.mockClear();
	updateRecords.mockClear();
	await keepsAbout(MIA);
	await keepsAbout(BEN);
	await store.saveAccount({ email: 'mia.privat@example.org', passwordHash: 'hash', stamp: 's1' });
});

describe('previewErase', () => {
	it('lists what would go and what would lose the name, without changing anything', async () => {
		const preview = await previewErase(' MIA@example.org ');
		expect(preview).toMatchObject({ email: MIA, name: 'Mia Beispiel' });
		expect(preview.items).toEqual([
			{ where: LAYOUT.partAssignments.tab, count: 1, how: 'remove' },
			{ where: LAYOUT.signups.tab, count: 1, how: 'anonymise' },
			{ where: LAYOUT.members.tab, count: 1, how: 'remove' },
			{ where: t.erase.stored.devices, count: 1, how: 'remove' },
			{ where: t.erase.stored.settings, count: 2, how: 'remove' }, // mail opt-out and tour
			{ where: t.erase.stored.practice, count: 1, how: 'remove' },
			{ where: t.practiceList.data, count: 1, how: 'remove' },
			{ where: t.rehearsalAsks.data, count: 1, how: 'remove' },
			{ where: t.lending.erased, count: 1, how: 'anonymise' }
		]);
		expect(deleteRows).not.toHaveBeenCalled();
		expect(updateRecords).not.toHaveBeenCalled();
		expect(await store.pushOf(MIA)).toHaveLength(1);
	});
});

describe('eraseMember', () => {
	it("removes the member's own data and leaves everyone else's alone", async () => {
		await eraseMember(MIA);
		expect(await store.pushOf(MIA)).toEqual([]);
		expect(await store.accountOf(MIA)).toBeNull();
		expect(await store.tourOf(MIA)).toBeNull();
		expect((await store.mailOptOuts()).has(MIA)).toBe(false);
		expect(await store.practiceOf(MIA)).toEqual([]);
		expect(await store.grantsOf(MIA)).toEqual([]);
		expect(await practiceList.of(MIA)).toEqual([]);
		expect(await practiceList.of(BEN)).toEqual(['egmont']);
		expect((await asks.forConcert('k1')).map((ask) => ask.email)).toEqual([BEN]);
		expect(forgetInviter).toHaveBeenCalledWith(MIA);
		expect(forgetInSwitch).toHaveBeenCalledWith(MIA);

		expect(await store.pushOf(BEN)).toHaveLength(1);
		expect(await store.accountOf(BEN)).not.toBeNull();
		expect(await store.tourOf(BEN)).toBe('done');
		expect(await store.practiceOf(BEN)).toHaveLength(1);
		expect(await store.grantsOf(BEN)).toHaveLength(1);
	});

	it('also ends the password account of their other address (#190)', async () => {
		await eraseMember(MIA);
		expect(await store.accountOf('mia.privat@example.org')).toBeNull();
	});

	it('keeps a borrowed instrument on record under a pseudonym', async () => {
		await eraseMember(MIA);
		expect(await lending.countBy(MIA)).toBe(0);
		expect(await lending.countBy(BEN)).toBe(1);
		const loans = (await lending.loans()).map((loan) => loan.email);
		expect(loans).toContain(BEN);
		expect(loans.filter((email) => email !== BEN)).toEqual([expect.not.stringContaining('mia')]);
	});

	it('changes the sheet after the app’s own data, and "Mitglieder" last, so a failed run can be repeated', async () => {
		await eraseMember(MIA);
		expect(writes.at(-1)).toBe('sheet members: delete rows 2');
		expect(writes).toContain('sheet partAssignments: delete rows 2');
		expect(writes).toContain('sheet signups: update rows 2');
		// Ben keeps his rows; only Mia's name goes from the part she assigned him.
		expect(writes).toContain('sheet partAssignments: update rows 3');
		expect(writes.filter((write) => write.includes('3'))).toEqual(['sheet partAssignments: update rows 3']);
	});

	it('refuses anything but one address before touching anything (#467)', async () => {
		await expect(eraseMember('')).rejects.toThrow();
		await expect(eraseMember('Mia Beispiel')).rejects.toThrow();
		expect(await store.pushOf(MIA)).toHaveLength(1);
		expect(writes).toEqual([]);
	});
});
