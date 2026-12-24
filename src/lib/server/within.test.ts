import { describe, expect, it } from 'vitest';
import { within } from './within.ts';

describe('what a page waits for (#634)', () => {
	it('sends what is there at once', async () => {
		expect(await within(Promise.resolve('Bach'), 50, null)).toEqual({ value: 'Bach' });
	});

	it('streams what takes longer', async () => {
		const { value } = await within(new Promise<string>((resolve) => setTimeout(() => resolve('Bach'), 40)), 5, '');
		expect(value).toBeInstanceOf(Promise);
		expect(await value).toBe('Bach');
	});

	it('never rejects, early or late', async () => {
		expect(await within<string | null>(Promise.reject(new Error('weg')), 50, null)).toEqual({ value: null });
		const late = await within<string | null>(new Promise((_, reject) => setTimeout(() => reject(new Error('weg')), 20)), 5, null);
		expect(await late.value).toBeNull();
	});
});
