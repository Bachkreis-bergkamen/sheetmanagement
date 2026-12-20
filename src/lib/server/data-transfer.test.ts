import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_ON } from '#lib/features.ts';
import { LAYOUT } from '#lib/repertoire/sheet.ts';
import { memoryStore } from './db/memory.ts';
import { seedDemoData } from './demo/seed.ts';

/** Saving into D1 (#186), setting up its tabs and the backup, against the memory store with the demo's data. */

let store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./repertoire.ts', async (original) => ({ ...(await original<typeof import('./repertoire.ts')>()), getRepertoire: vi.fn(async () => ({ ok: false })) }));

const { forgetDataState } = await import('./data-source.ts');
const { appendRecords, deleteRows, readTab, replaceRows, updateRecord } = await import('./sheet-writes.ts');
const { allData, backupTabs, BackupFormatError, restoreFromBackup } = await import('./data-transfer.ts');
const { dataTabs, setUpData } = await import('./data-setup.ts');

beforeEach(async () => {
	store = memoryStore();
	await seedDemoData(store);
	forgetDataState();
});

describe('saving into D1', () => {
	it('saves with the same functions, finding rows by content', async () => {
		let pieces = await readTab('pieces');
		const second = pieces.rows[1];
		await updateRecord('pieces', pieces, second.row, { notes: 'Neu eingerichtet' });
		await appendRecords('pieces', pieces, [{ title: 'Finlandia', composer: 'Sibelius' }]);
		pieces = await readTab('pieces');
		expect(pieces.rows.find((row) => row.values.title === second.values.title)?.values.notes).toBe('Neu eingerichtet');
		expect(pieces.rows.at(-1)?.values).toMatchObject({ title: 'Finlandia', composer: 'Sibelius' });

		// A piece in a programme can't go; one in none can.
		await expect(deleteRows('pieces', pieces, [pieces.rows[0].row])).rejects.toMatchObject({ status: 409 });
		await deleteRows('pieces', pieces, [pieces.rows.at(-1)!.row]);
		expect((await readTab('pieces')).rows.map((row) => row.values.title)).not.toContain('Finlandia');
	});

	it('follows a renamed piece into its programmes', async () => {
		const program = await readTab('program');
		const title = program.rows[0].values.piece;
		const pieces = await readTab('pieces');
		const row = pieces.rows.find((r) => r.values.title === title)!;
		await updateRecord('pieces', pieces, row.row, { title: `${title} (neu)` });
		const now = await readTab('program');
		expect(now.rows.filter((r) => r.values.piece === title)).toEqual([]);
		expect(now.rows[0].values.piece).toBe(`${title} (neu)`);
	});

	it('refuses a save to a row someone else changed meanwhile', async () => {
		const pieces = await readTab('pieces');
		await updateRecord('pieces', pieces, pieces.rows[0].row, { notes: 'eins' });
		await expect(updateRecord('pieces', pieces, pieces.rows[0].row, { notes: 'zwei' })).rejects.toMatchObject({ status: 409 });
	});

	it('replaces a generated tab without its padding', async () => {
		const columns = Object.keys(LAYOUT.missingParts.columns);
		const row = columns.map((column) => (column === 'fileId' ? 'f1' : column === 'done' ? true : ''));
		await replaceRows('missingParts', [row, columns.map(() => '')]);
		expect((await store.readData(['missingParts'])).missingParts!.map((r) => r.cells)).toEqual([{ fileId: 'f1', done: 'TRUE' }]);
	});
});

describe('setting up the tabs', () => {
	it('adds what a new installation lacks, with the preset\'s instrument groups, and leaves features that are off alone', async () => {
		store = memoryStore();
		const off = { ...ALL_ON, loans: false };
		const { createdTabs } = await setUpData({ features: off, sharedParts: { Flöte: ['Flöte 1', 'Flöte 2'] } });
		expect(createdTabs).toContain(LAYOUT.pieces.tab);
		expect(createdTabs).not.toContain(LAYOUT.loans.tab);
		const tabs = await dataTabs(off);
		expect(tabs.filter((tab) => !tab.present && !tab.off)).toEqual([]);
		expect(tabs.find((tab) => tab.key === 'loans')).toMatchObject({ present: false, off: true });
		expect((await readTab('instrumentGroups')).rows.map((row) => row.values.part)).toEqual(['Flöte']);
		// Again: nothing more to add, nothing changed.
		expect((await setUpData({ features: off })).createdTabs).toEqual([]);
	});
});

describe('backupTabs', () => {
	it('reads the tabs of a downloaded backup, numbered like sheet rows', () => {
		const tabs = backupTabs({ exportedAt: '2026-10-30T00:00:00Z', tabs: { pieces: [{ title: 'Elegie', duration: '' }, { title: 'Air' }] } });
		expect(tabs.pieces).toEqual([
			{ row: 2, cells: { title: 'Elegie' } },
			{ row: 3, cells: { title: 'Air' } }
		]);
	});

	it('leaves out unknown tabs, unknown columns and values that are not text', () => {
		const tabs = backupTabs({ tabs: { pieces: [{ title: 'Elegie', invented: 'x', duration: 3 }, 'nonsense'], invented: [{ a: 'b' }] } });
		expect(tabs).toEqual({ pieces: [{ row: 2, cells: { title: 'Elegie' } }] });
	});

	it('leaves out rows with nothing but an unticked checkbox', () => {
		const tabs = backupTabs({ tabs: { loans: [{ returned: 'FALSE' }, { piece: 'Elegie', returned: 'FALSE' }] } });
		expect(tabs).toEqual({ loans: [{ row: 3, cells: { piece: 'Elegie', returned: 'FALSE' } }] });
	});

	it('refuses anything that is not a backup', () => {
		for (const file of [null, {}, { tabs: [] }, { tabs: { invented: [] } }, [1, 2]]) expect(() => backupTabs(file)).toThrow(BackupFormatError);
	});
});

describe('restoreFromBackup', () => {
	it('brings back what "Alles herunterladen" saved, into a fresh database', async () => {
		const backup = JSON.parse(JSON.stringify(await allData()));
		const before = (await readTab('pieces')).rows.map((row) => row.values);

		store = memoryStore();
		forgetDataState();
		const plan = await restoreFromBackup(backup);
		expect(plan.skipped).toEqual([]);
		expect((await readTab('pieces')).rows.map((row) => row.values)).toEqual(before);
	});
});
