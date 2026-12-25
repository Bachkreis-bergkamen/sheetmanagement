import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localD1 } from '../db/local-d1.ts';
import { sqlStore, type D1 } from '../db/sql.ts';
import { newKeys, openBox, sealBox } from './box.ts';
import { CONTENTS, type Contents } from './contents.ts';
import type { SourceFile } from './sources.ts';
import { signedHeaders, type OutsideStorage } from './storage.ts';

/** The copy outside (#639), against SQLite and a storage in memory. */

const state = { db: localD1() as D1, env: {} as Record<string, string>, notices: [] as { title: string; body: string }[] };
let store = sqlStore(state.db);
vi.mock('cloudflare:workers', () => ({ env: {}, waitUntil: () => {} }));
vi.mock('../env.ts', async (original) => ({ ...(await original<typeof import('../env.ts')>()), appEnv: () => ({ ...state.env, DB: state.db }), isDemo: () => false }));
vi.mock('../db/index.ts', () => ({ getStore: () => store }));
vi.mock('../data-transfer.ts', () => ({ allData: async () => ({ tabs: { pieces: [{ title: 'Elegie' }] }, tables: {} }) }));
vi.mock('../members.ts', () => ({ today: () => day }));
vi.mock('../maintainers.ts', () => ({ maintainers: () => ['dev@example.org'] }));
vi.mock('../jobs/deliver.ts', () => ({
	channels: async () => ({}),
	channelsSetUp: () => true,
	deliver: async (_to: string, notice: { title: string; body: string }) => (state.notices.push(notice), 'push')
}));

const { copyOutside, copySettings, copyStatus, PIECE_BYTES } = await import('./index.ts');
const { images, scansIn } = await import('./sources.ts');

const DAY = 86_400_000;
const START = Date.UTC(2027, 0, 1);
let day = '2027-01-01';
const keys = await newKeys();

const objects = new Map<string, Uint8Array>();
let writes = 0;
const storage: OutsideStorage = {
	put: async (name, content) => (writes++, void objects.set(name, content)),
	get: async (name) => objects.get(name) ?? null,
	remove: async (name) => void objects.delete(name)
};

const bytesOf = (text: string) => new TextEncoder().encode(text);
const file = (id: string, content: Uint8Array | null, { version = '1', path = `Noten/${id}.pdf`, bytes = content?.length ?? 5 } = {}): SourceFile => ({
	id,
	version,
	path,
	bytes,
	read: async (offset, length) => content && content.slice(offset, offset + length)
});
let files: SourceFile[] = [];
const run = (now = START) => copyOutside(now, { storage, files: async () => files });
const open = async (name: string) => openBox(objects.get(name)!, name, keys.recoveryKey);
const contents = async (): Promise<Contents> => JSON.parse(new TextDecoder().decode(await open(CONTENTS)));
/** A file as someone gets it back. */
async function restored(path: string): Promise<Uint8Array | undefined> {
	const entry = (await contents()).files.find((one) => one.path === path);
	if (!entry) return undefined;
	const pieces = await Promise.all(Array.from({ length: entry.pieces }, (_, i) => open(`${entry.name}.${i}`)));
	return Uint8Array.from(pieces.flatMap((piece) => [...piece]));
}

beforeEach(async () => {
	state.db = localD1();
	store = sqlStore(state.db);
	await store.migrate();
	state.env = { COPY_URL: 'https://s3.example.org/bucket', COPY_KEY_ID: 'id', COPY_KEY_SECRET: 'secret', COPY_PUBLIC_KEY: keys.publicKey };
	state.notices = [];
	objects.clear();
	writes = 0;
	day = '2027-01-01';
	files = [file('a', bytesOf('Elegie')), file('b', bytesOf('Walzer'))];
});

describe('the settings', () => {
	it('is off without any, and writes nothing', async () => {
		state.env = {};
		expect(copySettings()).toEqual({ on: false });
		expect((await run()).ok).toBe(true);
		expect(objects.size).toBe(0);
	});

	it('says what is missing or wrong, and stays off', () => {
		delete state.env.COPY_KEY_SECRET;
		expect(copySettings()).toMatchObject({ on: false, problem: expect.stringContaining('COPY_KEY_SECRET') });
		state.env.COPY_KEY_SECRET = 'secret';
		state.env.COPY_PUBLIC_KEY = 'zu kurz';
		expect(copySettings()).toMatchObject({ on: false, problem: expect.stringContaining('COPY_PUBLIC_KEY') });
		state.env.COPY_PUBLIC_KEY = keys.publicKey;
		for (const url of ['http://s3.example.org/bucket', 'https://s3.example.org/']) {
			state.env.COPY_URL = url;
			expect(copySettings()).toMatchObject({ on: false, problem: expect.stringContaining('COPY_URL') });
		}
	});
});

describe('a round', () => {
	it('brings data and files outside, readable only with the recovery key', async () => {
		expect((await run()).ok).toBe(true);
		expect(await contents()).toMatchObject({ version: 1, data: 'daten-2027-01-01.box' });
		expect(new TextDecoder().decode(await open('daten-2027-01-01.box'))).toContain('Elegie');
		expect(await restored('Noten/b.pdf')).toEqual(bytesOf('Walzer'));
		for (const [name, box] of objects) {
			expect(name).toMatch(/^(dateien\/[0-9a-f]{40}\.0|daten-[\d-]+\.box|inhalt\.box)$/);
			expect(new TextDecoder().decode(box)).not.toMatch(/Elegie|Walzer/);
		}
		expect(await copyStatus(START)).toMatchObject({ finishedAt: START, files: 2, overdue: false, underWay: false });
	});

	it('takes several calls for many files, and lists the contents only once all are there', async () => {
		files = Array.from({ length: 30 }, (_, i) => file(`f${i}`, bytesOf(`Stück ${i}`)));
		await run();
		expect(objects.size).toBe(12);
		await run(START + 600_000);
		expect(objects.has(CONTENTS)).toBe(false);
		await run(START + 1_200_000);
		expect((await contents()).files).toHaveLength(30);
	});

	it('cuts a big file into pieces and puts it together again', async () => {
		const big = new Uint8Array(PIECE_BYTES + 1000).fill(7, PIECE_BYTES - 5);
		files = [file('big', big)];
		await run();
		const [entry] = (await contents()).files;
		expect(entry).toMatchObject({ pieces: 2, bytes: big.length });
		const parts = [await open(`${entry.name}.0`), await open(`${entry.name}.1`)];
		expect(parts.map((part) => part.length)).toEqual([PIECE_BYTES, 1000]);
		expect(parts[1].every((byte) => byte === 7)).toBe(true);
	});

	it('starts again after 30 days and copies only what changed', async () => {
		await run();
		writes = 0;
		await run(START + 29 * DAY);
		expect(writes).toBe(0);
		files = [file('a', bytesOf('Elegie, neu gescannt'), { version: '2' }), file('b', bytesOf('Walzer'), { path: 'Noten/Umbenannt/b.pdf' }), file('c', bytesOf('Marsch'))];
		day = '2027-01-31';
		await run(START + 30 * DAY);
		// Two files, the data and the contents; the old version of "a" is gone.
		expect(writes).toBe(4);
		expect([...objects.keys()].filter((name) => name.startsWith('dateien/'))).toHaveLength(3);
		expect(await restored('Noten/a.pdf')).toEqual(bytesOf('Elegie, neu gescannt'));
		expect(await restored('Noten/Umbenannt/b.pdf')).toEqual(bytesOf('Walzer'));
	});

	it('keeps what was deleted here for two more months, and the data of three rounds', async () => {
		const [a] = files;
		await run();
		files = [a];
		for (const [round, date] of ['2027-01-31', '2027-03-02', '2027-04-01', '2027-05-01'].entries()) {
			day = date;
			await run(START + (round + 1) * 30 * DAY);
			expect(!!(await restored('Noten/b.pdf')), date).toBe(round < 3);
		}
		expect([...objects.keys()].filter((name) => name.startsWith('daten-')).sort()).toEqual(['daten-2027-03-02.box', 'daten-2027-04-01.box', 'daten-2027-05-01.box']);
	});

	it('goes on without a file that vanished, and stops at an error', async () => {
		files = [file('weg', null), file('b', bytesOf('Walzer'))];
		await run();
		expect((await contents()).files.map(({ path }) => path)).toEqual(['Noten/b.pdf']);

		files = [{ ...file('c', bytesOf('Marsch')), read: () => Promise.reject(new Error('Drive is down')) }];
		await expect(run(START + 30 * DAY)).rejects.toThrow('Drive is down');
		expect(await copyStatus(START + 30 * DAY)).toMatchObject({ finishedAt: START, underWay: true });
	});

	it('starts from nothing at another place', async () => {
		await run();
		state.env.COPY_URL = 'https://s3.example.org/other';
		objects.clear();
		await run(START + DAY);
		expect(await restored('Noten/a.pdf')).toEqual(bytesOf('Elegie'));
	});
});

describe('the reminder', () => {
	it('comes once when no copy has ended for 40 days, also when each try fails', async () => {
		await run();
		files = [{ ...file('c', bytesOf('Marsch')), read: () => Promise.reject(new Error('Drive is down')) }];
		await run(START + 35 * DAY).catch(() => {});
		expect(state.notices).toEqual([]);
		for (const days of [41, 42]) await run(START + days * DAY).catch(() => {});
		expect(state.notices).toHaveLength(1);
		expect(await copyStatus(START + 42 * DAY)).toMatchObject({ overdue: true });
	});
});

describe('the encryption', () => {
	it('refuses another key, a changed box and another name', async () => {
		const box = await sealBox(bytesOf('Elegie'), 'a.0', keys.publicKey);
		expect(await openBox(box, 'a.0', keys.recoveryKey)).toEqual(bytesOf('Elegie'));
		await expect(openBox(box, 'a.0', (await newKeys()).recoveryKey)).rejects.toThrow('recovery key');
		await expect(openBox(box, 'b.0', keys.recoveryKey)).rejects.toThrow();
		box[box.length - 1] ^= 1;
		await expect(openBox(box, 'a.0', keys.recoveryKey)).rejects.toThrow();
	});
});

describe('the sources', () => {
	it('places scans by piece and leaves out Google’s own documents', () => {
		const pdf = { mimeType: 'application/pdf', size: 10 };
		const index = {
			pieces: [{ folderId: 'p', name: 'Walzer Nr. 1/2', category: 'Weihnachtsstücke', files: [{ id: '1', name: 'Flöte.pdf', subfolder: 'Holz', ...pdf }, { id: '2', name: 'Notizen', mimeType: 'application/vnd.google-apps.document' }] }],
			categoryFiles: [{ category: 'Weihnachtsstücke', files: [{ id: '3', name: 'Ablauf.pdf', ...pdf }] }]
		};
		expect(scansIn(index).map(({ path }) => path)).toEqual(['Noten/Weihnachtsstücke/Walzer Nr. 1∕2/Holz/Flöte.pdf', 'Noten/Weihnachtsstücke/Ablauf.pdf']);
	});

	it('lists every page of the images', async () => {
		const object = (key: string) => ({ key, etag: key, size: 3 });
		const found = await images({ list: async ({ cursor }) => (cursor ? { objects: [object('b')], truncated: false } : { objects: [object('a')], truncated: true, cursor: 'x' }), get: async () => null });
		expect(found.map(({ path }) => path)).toEqual(['Fotos/a', 'Fotos/b']);
	});
});

describe('signing', () => {
	it('is what AWS’s own library (botocore) makes of the same request', async () => {
		const settings = { region: 'eu-central-003', keyId: 'id', secret: 'secret' };
		const { authorization } = await signedHeaders('PUT', new URL('https://s3.example.org/bucket/dateien/ab12.0'), settings, new Date(START));
		expect(authorization).toBe(
			'AWS4-HMAC-SHA256 Credential=id/20270101/eu-central-003/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=0c17e2c25beba98973b7e7374d759d2eb372dba845546345535179017125531f'
		);
	});
});
