import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '#lib/config/index.ts';
import { LAYOUT } from '#lib/repertoire/sheet.ts';
import { memoryStore } from './db/memory.ts';
import type { Store } from './db/index.ts';

/** The data every page reads (#482): one read per version, fallbacks when it fails, and what Drive and the calendar add. */

let store: Store;
const background: Promise<unknown>[] = [];
const catalog = vi.fn();
const schedule = vi.fn();
const used = { settings: vi.fn() };
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./catalog.ts', () => ({ getCatalog: () => catalog() }));
vi.mock('./schedule.ts', () => ({ getSchedule: () => schedule() }));
vi.mock('./env.ts', () => ({ runInBackground: (work: Promise<unknown>) => void background.push(work), useStoredSettings: (settings: unknown) => used.settings(settings) }));
vi.mock('./sheet-lock.ts', () => ({ withSheetLock: <T>(run: () => Promise<T>) => run() }));

type Repertoire = typeof import('./repertoire.ts');
let repertoire: Repertoire;

/** A fresh Worker instance: nothing read yet, no sync done. */
async function instance() {
	vi.resetModules();
	repertoire = await import('./repertoire.ts');
}

async function setUp() {
	for (const tab of ['pieces', 'concerts', 'program'] as const) await store.addDataTab(tab);
	await store.appendData('pieces', [{ title: 'Moldau', driveFolderId: 'f1' }]);
}

const folder = (id: string, title: string) => ({ id, title, folderName: title, parts: [], sections: [] });

beforeEach(async () => {
	store = memoryStore();
	background.length = 0;
	catalog.mockReset().mockResolvedValue({ ok: false, reason: 'failed' });
	schedule.mockReset().mockResolvedValue({ ok: false, reason: 'failed' });
	used.settings.mockReset();
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	await instance();
});

describe('getRepertoire', () => {
	it('names the tabs that are missing before the setup', async () => {
		await store.addDataTab('pieces');
		expect(await repertoire.getRepertoire()).toEqual({ ok: false, reason: 'not-set-up', missingTabs: [LAYOUT.concerts.tab, LAYOUT.program.tab] });
		expect(console.error).not.toHaveBeenCalled();
	});

	it('says so when the database fails, instead of throwing', async () => {
		store.readAllData = () => Promise.reject(new Error('D1 down'));
		expect(await repertoire.getRepertoire()).toEqual({ ok: false, reason: 'failed' });
	});

	it('reads everything once per version, also for several requests at once', async () => {
		await setUp();
		const read = vi.spyOn(store, 'readAllData');
		const version = vi.spyOn(store, 'dataState');
		await Promise.all([repertoire.getRepertoire(), repertoire.getLoans(), repertoire.getSignups()]);
		await repertoire.getRepertoire();
		expect(read).toHaveBeenCalledTimes(1);
		// The version came with the data: a new instance's first page doesn't ask for it apart (#187).
		expect(version).not.toHaveBeenCalled();
	});

	it('shows a change by another instance after a forced read', async () => {
		await setUp();
		await repertoire.getRepertoire();
		await store.appendData('pieces', [{ title: 'Bolero' }]);
		const result = await repertoire.getRepertoire({ force: true });
		expect(result.ok && result.repertoire.pieces.map((piece) => piece.title)).toEqual(['Moldau', 'Bolero']);
	});
});

describe('a database that stops answering', () => {
	it('leaves what this instance knew in place', async () => {
		await setUp();
		await repertoire.getRepertoire();
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
		store.dataState = () => Promise.reject(new Error('D1 down'));
		const result = await repertoire.getRepertoire();
		vi.useRealTimers();
		expect(result.ok && result.repertoire.pieces.map((piece) => piece.title)).toEqual(['Moldau']);
	});
});

describe('adding from Drive and the calendar', () => {
	const synced = async () => {
		await repertoire.getRepertoire();
		await Promise.all(background);
		return (await store.readData()).pieces!.map((row) => row.cells.title);
	};

	it('adds a new folder once, after the response', async () => {
		await setUp();
		catalog.mockResolvedValue({ ok: true, catalog: { pieces: [folder('f1', 'Moldau'), folder('f2', 'Bolero')] } });
		schedule.mockResolvedValue({ ok: true, events: [], snapshot: {} });
		expect(await synced()).toEqual(['Moldau', 'Bolero']);
		// Right after, the same instance doesn't look again.
		const jobs = background.length;
		await repertoire.getRepertoire();
		expect(background).toHaveLength(jobs);
		await instance();
		expect(await synced()).toEqual(['Moldau', 'Bolero']);
	});

	it('adds nothing while one source fails: its rows would look new', async () => {
		await setUp();
		catalog.mockResolvedValue({ ok: true, catalog: { pieces: [folder('f2', 'Bolero')] } });
		expect(await synced()).toEqual(['Moldau']);
	});

	it('leaves out a folder the database refuses, and still adds the others', async () => {
		await setUp();
		const { DataCheckError } = await import('./db/schema.ts');
		const append = store.appendData.bind(store);
		store.appendData = async (tab, rows) => {
			if (rows[0].title === 'Finlandia') throw new DataCheckError('unique', 'pieces', 'title', 'Finlandia');
			return append(tab, rows);
		};
		catalog.mockResolvedValue({ ok: true, catalog: { pieces: [folder('f1', 'Moldau'), folder('f9', 'Finlandia'), folder('f2', 'Bolero')] } });
		schedule.mockResolvedValue({ ok: true, events: [], snapshot: {} });
		expect(await synced()).toEqual(['Moldau', 'Bolero']);
	});
});

describe('parts of the data', () => {
	it('are null where a tab is optional and missing, empty where the page needs a list', async () => {
		await setUp();
		expect(await Promise.all([repertoire.getSignups(), repertoire.getRehearsalPlan(), repertoire.getLoans(), repertoire.getAttendance(), repertoire.getInstrumentGroups()])).toEqual([null, null, null, null, null]);
		expect((await repertoire.getMissingPartsDone()).size).toBe(0);
		expect((await repertoire.getScanTasks()).size).toBe(0);
		expect((await repertoire.getRehearsalNotes()).byEvent.size).toBe(0);
	});

	it('fall back the same way when the data cannot be read', async () => {
		store.readAllData = () => Promise.reject(new Error('D1 down'));
		expect(await repertoire.getSignups()).toBeNull();
		expect(await repertoire.getFeedback()).toBeNull();
		expect(console.error).toHaveBeenCalledTimes(1);
		expect((await repertoire.getRehearsalNotes()).byEvent.size).toBe(0);
		expect(await repertoire.getMusicConfig()).toEqual(config);
	});

	it('tell a database that is not set up from one that failed, for the sign-in', async () => {
		expect(await repertoire.readAccessList()).toEqual({ list: null, failed: false });
		store.readAllData = () => Promise.reject(new Error('D1 down'));
		await instance();
		expect(await repertoire.readAccessList()).toEqual({ list: null, failed: true });
	});

	it('hand the saved settings on, and keep the old ones when reading fails', async () => {
		await setUp();
		await store.addDataTab('settings');
		await store.appendData('settings', [{ key: LAYOUT.settings.keys.name, value: 'Stadtorchester' }]);
		await repertoire.refreshStoredSettings();
		expect(used.settings).toHaveBeenCalledWith(expect.objectContaining({ name: 'Stadtorchester' }));
		used.settings.mockClear();
		store.readAllData = () => Promise.reject(new Error('D1 down'));
		await instance();
		await repertoire.refreshStoredSettings();
		expect(used.settings).not.toHaveBeenCalled();
	});
});
