import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AT_ONCE_MAX_AGE_MS, networkOr, PATIENCE_MS, SEND_MS, sendWithin, showAtOnce } from './patience.ts';

describe('networkOr (#303)', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	const copy = new Response('copy');
	const answer = (body: string, after: number) => new Promise<Response>((resolve) => setTimeout(() => resolve(new Response(body)), after));

	it('takes the network when it answers in time', async () => {
		const result = networkOr(answer('fresh', 100), async () => copy);
		await vi.advanceTimersByTimeAsync(100);
		expect(await (await result).text()).toBe('fresh');
	});

	it('shows the copy when the network hangs', async () => {
		const result = networkOr(answer('fresh', 60_000), async () => copy);
		await vi.advanceTimersByTimeAsync(PATIENCE_MS);
		expect(await result).toBe(copy);
	});

	it('waits for the network when there is no copy', async () => {
		const result = networkOr(answer('fresh', 10_000), async () => undefined);
		await vi.advanceTimersByTimeAsync(10_000);
		expect(await (await result).text()).toBe('fresh');
	});

	it('falls back to the copy at once when the request fails, and rejects without one', async () => {
		expect(await networkOr(Promise.reject(new TypeError('offline')), async () => copy)).toBe(copy);
		await expect(networkOr(Promise.reject(new TypeError('offline')), async () => undefined)).rejects.toThrow('offline');
	});
});

describe('showAtOnce (#187)', () => {
	const now = Date.parse('2026-12-01T12:00:00Z');
	const start = { path: '/', search: '', cache: 'default' as RequestCache };

	it('opens the start page from a copy kept within a week, online', () => {
		expect(showAtOnce(start, now - 3_600_000, now, true)).toBe(true);
		expect(showAtOnce(start, now - AT_ONCE_MAX_AGE_MS + 1, now, true)).toBe(true);
	});

	it('waits for the network for an old copy, none, or one from the future', () => {
		expect(showAtOnce(start, now - AT_ONCE_MAX_AGE_MS, now, true)).toBe(false);
		expect(showAtOnce(start, null, now, true)).toBe(false);
		expect(showAtOnce(start, Number.NaN, now, true)).toBe(false);
		expect(showAtOnce(start, now + 60_000, now, true)).toBe(false);
	});

	it('also for "Meine Noten" and a piece page, not for other pages', () => {
		expect(showAtOnce({ ...start, path: '/meine-noten' }, now, now, true)).toBe(true);
		expect(showAtOnce({ ...start, path: '/stuecke/abc123' }, now, now, true)).toBe(true);
		expect(showAtOnce({ ...start, path: '/stuecke' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, path: '/stuecke/abc123/bearbeiten' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, path: '/kalender' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, path: '/ueben/abc123' }, now, now, true)).toBe(false);
	});

	it('only opened plainly and online', () => {
		expect(showAtOnce({ ...start, path: '/meine-noten', search: '?konzert=x' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, search: '?probe=1' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, cache: 'reload' }, now, now, true)).toBe(false);
		expect(showAtOnce({ ...start, cache: 'no-cache' }, now, now, true)).toBe(false);
		// Offline the copy comes anyway, through the usual fallback.
		expect(showAtOnce(start, now, now, false)).toBe(false);
	});
});

describe('sendWithin (#303)', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	/** A request that never answers, until it is aborted. */
	const hanging = vi.fn((_: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))));

	it('gives up on a request that hangs, after SEND_MS', async () => {
		vi.stubGlobal('fetch', hanging);
		const result = sendWithin('/api/ueben', { method: 'POST' });
		const settled = expect(result).rejects.toMatchObject({ name: 'TimeoutError' });
		await vi.advanceTimersByTimeAsync(SEND_MS - 1);
		expect(hanging).toHaveBeenCalledWith('/api/ueben', expect.objectContaining({ method: 'POST' }));
		await vi.advanceTimersByTimeAsync(1);
		await settled;
	});

	it('passes an answer in time through', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response('ok')));
		expect(await (await sendWithin('/api/ueben')).text()).toBe('ok');
	});
});
