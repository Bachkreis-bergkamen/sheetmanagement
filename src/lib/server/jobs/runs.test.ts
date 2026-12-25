import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../db/memory.ts';

const state = { store: memoryStore(), kv: null as object | null, order: [] as string[], copy: true, onParts: async () => {} };
const job = (name: string) => async () => (state.order.push(name), { ok: true, summary: 'done' });

vi.mock('../env.ts', () => ({ appEnv: () => ({ CACHE: { get: async () => state.kv } }) }));
vi.mock('../db/index.ts', () => ({ getStore: () => state.store }));
vi.mock('../audience.ts', () => ({ sendAudienceMails: job('audience') }));
vi.mock('./warm.ts', () => ({ warmCaches: job('warm') }));
vi.mock('../outside-copy/index.ts', () => ({ copyOutside: job('copy'), copySettings: () => ({ on: state.copy }) }));
vi.mock('./website.ts', () => ({ watchWebsite: job('website') }));
vi.mock('./reminders.ts', () => ({ sendReminders: job('reminders') }));
vi.mock('./check.ts', () => ({ checkConnections: job('check') }));
vi.mock('./parts.ts', () => ({
	checkParts: async () => {
		await state.onParts();
		throw new Error('Drive is down');
	}
}));
vi.mock('./retention.ts', () => ({ applyRetention: job('retention') }));
vi.mock('./errors.ts', () => ({ announceErrors: job('errors') }));
vi.mock('./backup.ts', () => ({ backupData: job('backup') }));
vi.mock('./tickets.ts', () => ({ pruneTicketOrders: job('tickets') }));
vi.mock('./trips.ts', () => ({ pruneTripLists: job('trips') }));
vi.mock('./program.ts', () => ({ rollCurrentProgram: job('program') }));

const { dueJobs, JOB_NAMES, lastRuns, runDueJobs, runJob } = await import('./index.ts');
const MINUTE = 60_000;

describe('the last runs', () => {
	beforeEach(() => {
		Object.assign(state, { store: memoryStore(), kv: null, order: [], copy: true, onParts: async () => {} });
	});

	it('runs a few due jobs per call and the others on the next ones, and records a failure', async () => {
		const start = Date.now();
		expect(Object.keys(await runDueJobs(start))).toEqual(JOB_NAMES.slice(0, 4));
		expect(Object.keys(await runDueJobs(start))).toEqual(JOB_NAMES.slice(4, 8));
		expect(Object.keys(await runDueJobs(start))).toEqual(JOB_NAMES.slice(8, 12));
		expect(Object.keys(await runDueJobs(start))).toEqual(JOB_NAMES.slice(12));
		expect(await runDueJobs(start)).toEqual({});
		const runs = await lastRuns();
		expect(Object.keys(runs)).toEqual(JOB_NAMES);
		// A job that threw is recorded as failed, and doesn't stop the others.
		expect(runs.parts).toMatchObject({ ok: false, summary: 'Drive is down', auto: true });
		expect(runs.trips).toMatchObject({ ok: true, auto: true });
	});

	it('goes on after a job the Worker died in: the ones before stay done, the others run, it comes last', async () => {
		// Not about the website's check and the copy outside, which would take a place in every call.
		state.copy = false;
		state.kv = { website: { ok: true, summary: '', at: Date.now() + 120 * MINUTE, ms: 1, auto: true } };
		// The Worker is gone in the middle of "parts": its call never comes back.
		const died = new Promise<void>((resolve) => (state.onParts = () => (resolve(), new Promise(() => {}))));
		void runDueJobs();
		await died;
		expect(Object.keys(await lastRuns())).toEqual(['website', 'warm', 'reminders', 'check']);
		// It may still be running: a call right after leaves it alone.
		state.order = [];
		expect(await runDueJobs(Date.now() + 10 * MINUTE)).toEqual({});

		state.onParts = async () => {};
		const later = Date.now() + 20 * MINUTE;
		await runDueJobs(later);
		expect((await lastRuns()).parts).toMatchObject({ ok: false, died: true, summary: expect.stringContaining('Worker') });
		expect(state.order).toEqual(['warm', 'retention', 'errors', 'backup']);
		await runDueJobs(later);
		// The hour is over: tried again, after everything else that is due.
		expect(dueJobs(await lastRuns(), Date.now() + 61 * MINUTE)).toEqual(['warm', 'reminders', 'errors', 'audience', 'parts']);
		await runJob('parts', true);
		expect((await lastRuns()).parts?.died).toBeUndefined();
	});

	it('keeps the other jobs\' runs when one is started by hand', async () => {
		await runDueJobs();
		expect(await runJob('check', false)).toMatchObject({ ok: true, auto: false });
		const runs = await lastRuns();
		expect(runs.check?.auto).toBe(false);
		expect(runs.warm?.auto).toBe(true);
	});

	it('starts from the runs KV had before (#348), so a deploy doesn\'t run everything again', async () => {
		const recent = { ok: true, summary: '', at: Date.now(), ms: 1, auto: true };
		state.kv = Object.fromEntries(JOB_NAMES.map((name) => [name, recent]));
		expect(await runDueJobs()).toEqual({});
	});

	it('runs the jobs all the same when the database doesn\'t answer', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(state.store, 'setState').mockRejectedValue(new Error('D1 is away'));
		vi.spyOn(state.store, 'getState').mockRejectedValue(new Error('D1 is away'));
		const done = await runJob('check', false);
		expect(done.ok).toBe(true);
		expect((await lastRuns()).check).toEqual(done);
	});
});
