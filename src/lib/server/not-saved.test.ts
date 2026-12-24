import { error } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notSaved } from './not-saved.ts';

const thrown = (work: () => unknown) => {
	try {
		work();
	} catch (cause) {
		return cause;
	}
	throw new Error('nothing was thrown');
};

describe('what a form answers when its save threw', () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	afterEach(() => log.mockClear());

	it('keeps the reason of a refused save, and logs nothing', () => {
		expect(notSaved('Saving a loan', thrown(() => error(409, 'Das gibt es schon.')), 'Hat nicht geklappt.')).toEqual({ status: 409, message: 'Das gibt es schon.' });
		expect(log).not.toHaveBeenCalled();
	});

	it('logs anything else and says it failed, without the details', () => {
		const cause = new Error('D1_ERROR: no such table');
		expect(notSaved('Saving a loan', cause, 'Hat nicht geklappt.')).toEqual({ status: 503, message: 'Hat nicht geklappt.' });
		expect(log).toHaveBeenCalledWith('Saving a loan failed:', cause);
	});
});
