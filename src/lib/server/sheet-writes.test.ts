import { beforeEach, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { LAYOUT } from '#lib/repertoire/sheet.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { memoryStore } from './db/memory.ts';
import { sqlStore } from './db/sql.ts';
import type { Store } from './db/index.ts';

/** Saves into the orchestra's data (#482): each lands on the row it was read from, or is refused with a reason. */

let store: Store;
const getRepertoire = vi.fn(async (_options?: { force?: boolean }) => ({ ok: true }));
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./repertoire.ts', () => ({ getRepertoire: (options: { force?: boolean }) => getRepertoire(options) }));
vi.mock('./sheet-lock.ts', () => ({ withSheetLock: <T>(run: () => Promise<T>) => run() }));

const { appendRecords, deleteRows, ensureTab, readTab, refreshAfterWrite, replaceRows, SheetLayoutError, updateRecord, updateRecords } = await import('./sheet-writes.ts');
const { dataState } = await import('./data-source.ts');

/** The refusal's status and text; fails the test when nothing was refused. */
async function refusal(work: Promise<unknown>): Promise<{ status: number; message: string }> {
	try {
		await work;
	} catch (cause) {
		if (isHttpError(cause)) return { status: cause.status, message: cause.body.message };
		throw cause;
	}
	throw new Error('was not refused');
}

const titles = async () => (await readTab('pieces')).rows.map((row) => row.values.title);

describeStore('sheet writes', { sql: sqlStore, memory: memoryStore }, (make) => {
	beforeEach(async () => {
		store = make();
		await ensureTab('pieces');
		await appendRecords('pieces', await readTab('pieces'), [{ title: 'Moldau', composer: 'Smetana' }, { title: 'Bolero', composer: 'Ravel' }, { title: 'Egmont' }]);
	});

	it('reads a tab as rows numbered from 2, and names the tab that does not exist', async () => {
		const table = await readTab('pieces');
		expect(table.rows.map((row) => [row.row, row.values.title])).toEqual([[2, 'Moldau'], [3, 'Bolero'], [4, 'Egmont']]);
		await expect(readTab('wishes')).rejects.toBeInstanceOf(SheetLayoutError);
		await expect(readTab('wishes')).rejects.toThrow(LAYOUT.wishes.tab);
	});

	it('creates a tab once: a second time keeps its rows', async () => {
		await ensureTab('pieces');
		expect(await titles()).toEqual(['Moldau', 'Bolero', 'Egmont']);
	});

	it('refuses values for a column the tab lacks instead of losing them', async () => {
		const table = { ...(await readTab('pieces')), missing: ['duration' as const] };
		await expect(appendRecords('pieces', table, [{ title: 'Finlandia', duration: '8:00' }])).rejects.toThrow(LAYOUT.pieces.columns.duration);
		// An empty value for it loses nothing.
		await appendRecords('pieces', table, [{ title: 'Finlandia', duration: '' }]);
		expect(await titles()).toContain('Finlandia');
	});

	it('changes only the cells given, and empties a cell set to ""', async () => {
		await updateRecord('pieces', await readTab('pieces'), 2, { notes: 'Fluss' });
		await updateRecord('pieces', await readTab('pieces'), 2, { composer: '' });
		expect((await readTab('pieces')).rows[0].values).toMatchObject({ title: 'Moldau', composer: '', notes: 'Fluss' });
	});

	it('adds up several updates to one row', async () => {
		await updateRecords('pieces', await readTab('pieces'), [
			{ row: 3, values: { notes: 'laut' } },
			{ row: 3, values: { genre: 'Ballett' } }
		]);
		expect((await readTab('pieces')).rows[1].values).toMatchObject({ title: 'Bolero', notes: 'laut', genre: 'Ballett' });
	});

	it('finds the row again when others were deleted since it was read', async () => {
		const before = await readTab('pieces');
		await deleteRows('pieces', before, [2]);
		await updateRecord('pieces', before, 4, { notes: 'Ouvertüre' });
		expect((await readTab('pieces')).rows.map((row) => [row.values.title, row.values.notes])).toEqual([['Bolero', ''], ['Egmont', 'Ouvertüre']]);
	});

	it('refuses a change or delete of a row someone else changed meanwhile', async () => {
		const before = await readTab('pieces');
		await updateRecord('pieces', before, 2, { notes: 'von Mia' });
		expect((await refusal(updateRecord('pieces', before, 2, { notes: 'von Ben' }))).status).toBe(409);
		expect((await refusal(deleteRows('pieces', before, [2]))).status).toBe(409);
		expect((await readTab('pieces')).rows[0].values).toMatchObject({ title: 'Moldau', notes: 'von Mia' });
	});

	it('says which column holds a name that is taken, and saves none of the rows', async () => {
		const { status, message } = await refusal(appendRecords('pieces', await readTab('pieces'), [{ title: 'Finlandia' }, { title: 'MOLDAU' }]));
		expect(status).toBe(409);
		expect(message).toContain(LAYOUT.pieces.columns.title);
		expect(await titles()).toEqual(['Moldau', 'Bolero', 'Egmont']);
	});

	it('never deletes the header, and does nothing for an empty list', async () => {
		const table = await readTab('pieces');
		const { version } = await store.dataState();
		await deleteRows('pieces', table, [1]);
		await deleteRows('pieces', table, []);
		await updateRecords('pieces', table, []);
		await appendRecords('pieces', table, []);
		await replaceRows('missingParts', []);
		expect((await store.dataState()).version).toBe(version);
		expect(await titles()).toHaveLength(3);
	});

	it('replaces a generated tab whole, leaving out blank rows', async () => {
		const columns = Object.keys(LAYOUT.missingParts.columns);
		const row = (fileId: string) => columns.map((column) => (column === 'fileId' ? fileId : ''));
		await replaceRows('missingParts', [row('f1'), row('f2')]);
		await replaceRows('missingParts', [row('f3'), columns.map(() => '')]);
		expect((await readTab('missingParts')).rows.map((each) => each.values.fileId)).toEqual(['f3']);
	});

	it('lets this instance see a new version at once, also after a refused save', async () => {
		const before = (await dataState()).version;
		await updateRecord('pieces', await readTab('pieces'), 2, { notes: 'neu' });
		expect((await dataState()).version).toBeGreaterThan(before);
		// Another instance saves; a refusal here must not leave the old version in the memo.
		await store.appendData('pieces', [{ title: 'Finlandia' }]);
		await refusal(appendRecords('pieces', await readTab('pieces'), [{ title: 'Moldau' }]));
		expect((await dataState()).version).toBe((await store.dataState()).version);
	});
});

it('reads everything again after a write', async () => {
	await refreshAfterWrite();
	expect(getRepertoire).toHaveBeenLastCalledWith({ force: true });
});
