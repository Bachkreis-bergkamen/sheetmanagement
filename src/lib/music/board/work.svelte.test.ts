import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import type { Board } from '../part-board.ts';
import { BoardWork } from './work.svelte.ts';

const invalidateAll = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('$app/navigation', () => ({ invalidateAll }));

const boardOf = (text: string): Board => ({ slots: [{ text, kind: 'voice', files: [], shared: [], standIns: [] }], loose: [], fromFiles: false });
const pdf = new Blob(['%PDF'], { type: 'application/pdf' });

/** Every request, and what is answered: the app's own steps by name, Drive by "PUT". */
let calls: { step: string; body?: Record<string, unknown> }[];
let answers: Record<string, () => Response>;

beforeEach(() => {
	calls = [];
	answers = { start: () => Response.json({ url: 'https://drive.test/upload' }), done: () => Response.json({}), bin: () => Response.json({ ok: true }) };
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
		const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
		const step = (body?.step as string) ?? init?.method ?? 'GET';
		calls.push({ step, body });
		return answers[step]?.() ?? new Response();
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	invalidateAll.mockClear();
});

const given = { pieceId: 'a', board: boardOf('Flöte'), maxBytes: 100 };

describe('BoardWork', () => {
	it('trusts the board that came back from a change, until another piece is shown', async () => {
		let now = given;
		const work = new BoardWork(() => now);
		answers.assign = () => Response.json({ name: 'x.pdf', board: boardOf('Oboe') });
		expect(work.board.slots[0].text).toBe('Flöte');
		await work.post({ step: 'assign' });
		expect(work.board.slots[0].text).toBe('Oboe');
		now = { ...given, pieceId: 'b', board: boardOf('Horn') };
		expect(work.board.slots[0].text).toBe('Horn');
	});

	it('says what is running and what came of it, and reads the page again', async () => {
		const work = new BoardWork(() => given);
		const running = work.run('Lade …', async () => 'Fertig.');
		expect(work.busy).toBe('Lade …');
		await running;
		expect(work.busy).toBe('');
		expect(work.message).toEqual({ ok: true, text: 'Fertig.' });
		expect(invalidateAll).toHaveBeenCalledOnce();
	});

	it('shows the words the server refuses with', async () => {
		const work = new BoardWork(() => given);
		answers.assign = () => Response.json({ message: 'Die Zeile ist belegt.' }, { status: 409 });
		await work.run('…', () => work.post({ step: 'assign' }));
		expect(work.message).toEqual({ ok: false, text: 'Die Zeile ist belegt.' });
		expect(work.busy).toBe('');
	});

	it('uploads under the part, to Drive itself, and says which file it replaced', async () => {
		const work = new BoardWork(() => given);
		answers.start = () => Response.json({ url: 'https://drive.test/upload', replacedId: 'old' });
		expect(await work.send(pdf, ' Flöte 1 ', 'scan.pdf', ['old'])).toBe('old');
		expect(calls.map((call) => call.step)).toEqual(['start', 'PUT']);
		expect(calls[0].body).toMatchObject({ name: 'scan.pdf', part: 'Flöte 1', size: 4, replace: ['old'] });
	});

	it('uploads neither an empty file nor one that is too large', async () => {
		const work = new BoardWork(() => given);
		await expect(work.send(new Blob([]), 'Flöte', 'leer.pdf')).rejects.toThrow(t.pieceFolder.tooLarge);
		await expect(work.send(new Blob(['x'.repeat(101)]), 'Flöte', 'groß.pdf')).rejects.toThrow(t.pieceFolder.tooLarge);
		expect(calls).toEqual([]);
	});

	it('explains a full Drive in its own words', async () => {
		const work = new BoardWork(() => given);
		answers.PUT = () => Response.json({ error: { message: 'no', errors: [{ reason: 'storageQuotaExceeded' }] } }, { status: 403 });
		await expect(work.send(pdf, 'Flöte', 'a.pdf')).rejects.toThrow(t.pieceFolder.noQuota);
	});

	it('never bins an original that a result was uploaded into', async () => {
		const work = new BoardWork(() => given);
		await work.binOriginals(['a', 'b'], ['b', undefined]);
		await work.binOriginals(['b'], ['b']);
		expect(calls).toEqual([{ step: 'bin', body: { step: 'bin', fileIds: ['a'] } }]);
	});

	it('tells which originals couldn’t go to the bin', async () => {
		const work = new BoardWork(() => given);
		answers.bin = () => Response.json({ ok: true, aside: ['a.pdf'], kept: ['b.pdf'] });
		expect(await work.binOriginals(['a', 'b'], [])).toEqual({ kept: true, note: `${t.pieceFolder.aside('a.pdf')} ${t.pieceFolder.kept('b.pdf')}` });
	});

	it('goes on when one of several files fails, and names it', async () => {
		const work = new BoardWork(() => given);
		work.crooked = { a: [1], b: [2] };
		const files = ['a', 'b'].map((id) => ({ id, fileName: `${id}.pdf` }));
		await work.reviseAll(files, false, (i, n) => `${i}/${n}`, (n) => `${n} fertig.`, async ({ id }) => {
			if (id === 'a') throw new Error('kaputt');
			return pdf;
		});
		expect(work.message?.ok).toBe(false);
		expect(work.message?.text).toContain('1 fertig.');
		expect(work.message?.text).toContain('a.pdf (kaputt)');
		// The one that failed is still known to be crooked.
		expect($state.snapshot(work.crooked)).toEqual({ a: [1] });
	});

	it('stops after the current file when asked to', async () => {
		const work = new BoardWork(() => given);
		const files = ['a', 'b', 'c'].map((id) => ({ id, fileName: `${id}.pdf` }));
		await work.reviseAll(files, true, (i, n) => `${i}/${n}`, (n) => `${n} fertig.`, async () => {
			work.stoppable = false;
			return pdf;
		});
		expect(work.message).toEqual({ ok: true, text: '1 fertig.' });
		expect(calls.filter((call) => call.step === 'start')).toHaveLength(1);
	});
});
