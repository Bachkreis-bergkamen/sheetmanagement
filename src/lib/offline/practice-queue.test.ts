import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_QUEUED_SECONDS } from '#lib/practice/practice.ts';
import { SEND_MS } from './patience.ts';
import { addToQueue, outcome, queuePractice, sendQueuedPractice } from './practice-queue.ts';

describe('practice time kept on the device (#304)', () => {
	it('adds up per part, at most one opening’s worth', () => {
		let queue = addToQueue({}, 'a', 30);
		queue = addToQueue(queue, 'a', 30);
		queue = addToQueue(queue, 'b', 12.4);
		expect(queue).toEqual({ a: 60, b: 12 });
		expect(addToQueue({ a: MAX_QUEUED_SECONDS - 10 }, 'a', 60).a).toBe(MAX_QUEUED_SECONDS);
		expect(addToQueue(queue, 'a', 0)).toBe(queue);
	});

	it('tells a report that counted or was refused for good from one to send again', () => {
		expect(outcome(204)).toBe('sent');
		expect(outcome(409)).toBe('refused');
		expect(outcome(404)).toBe('refused');
		expect(outcome(403)).toBe('refused');
		expect(outcome(503)).toBe('retry');
		expect(outcome(429)).toBe('retry');
		expect(outcome(500)).toBe('retry');
	});
});

describe('sendQueuedPractice on an answer that gets lost (#303)', () => {
	const account = 'anna@example.org';
	let stored: Map<string, string>;
	const bodies = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));

	beforeEach(() => {
		vi.useFakeTimers();
		stored = new Map();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => stored.get(key) ?? null,
			setItem: (key: string, value: string) => void stored.set(key, value),
			removeItem: (key: string) => void stored.delete(key)
		});
		vi.stubGlobal('navigator', { onLine: true });
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('sends a report again with the same id and seconds, and time added meanwhile apart', async () => {
		queuePractice(account, 'a.pdf', 600);
		const hanging = vi.fn((_: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))));
		vi.stubGlobal('fetch', hanging);
		const first = sendQueuedPractice(account);
		await vi.advanceTimersByTimeAsync(SEND_MS);
		await first;
		// Practised more while the first report was out.
		queuePractice(account, 'a.pdf', 60);

		const answering = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', answering);
		await sendQueuedPractice(account);

		const [lost] = bodies(hanging);
		const [again, more] = bodies(answering);
		expect(lost).toMatchObject({ file: 'a.pdf', seconds: 600, queued: true });
		expect(again).toEqual(lost);
		expect(more).toMatchObject({ file: 'a.pdf', seconds: 60 });
		expect(more.report).not.toBe(lost.report);
		expect([...stored.keys()]).toEqual([]);
	});

	it('keeps the report while the server is busy', async () => {
		queuePractice(account, 'a.pdf', 120);
		vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
		await sendQueuedPractice(account);
		const answering = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', answering);
		await sendQueuedPractice(account);
		expect(bodies(answering)).toHaveLength(1);
		expect(bodies(answering)[0]).toMatchObject({ file: 'a.pdf', seconds: 120 });
	});
});
