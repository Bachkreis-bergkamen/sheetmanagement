import { describe, expect, it } from 'vitest';
import { readMarks, serverTiming, slowPageLine, timed, type Reads } from './timing.ts';

describe('serverTiming', () => {
	it('lists each part with its duration, to a tenth of a millisecond', () => {
		expect(serverTiming([['settings', 1.234], ['access', 0], ['page', 85.06]])).toBe('settings;dur=1.2, access;dur=0, page;dur=85.1');
	});
});

describe('timed', () => {
	it('keeps how long a read took, and passes its value through', async () => {
		const reads: Reads = new Map();
		const value = await timed({ reads }, 'library', new Promise((resolve) => setTimeout(() => resolve(42), 20)));
		expect(value).toBe(42);
		expect(reads.get('library')).toBeGreaterThanOrEqual(15);
	});

	it('times a read that fails, and still fails', async () => {
		const reads: Reads = new Map();
		await expect(timed({ reads }, 'answers', Promise.reject(new Error('down')))).rejects.toThrow('down');
		expect(reads.has('answers')).toBe(true);
	});

	it('only passes through without a place to keep it (tests, jobs)', async () => {
		expect(await timed({}, 'library', 7)).toBe(7);
	});
});

describe('readMarks and slowPageLine', () => {
	const reads: Reads = new Map([
		['answers', 90.4],
		['library', 1180.2]
	]);

	it('names the reads apart from the hook’s marks, slowest first', () => {
		expect(readMarks(reads)).toEqual([
			['read.library', 1180.2],
			['read.answers', 90.4]
		]);
	});

	it('says in one line where the time went', () => {
		expect(slowPageLine('/', [['settings', 3.2], ['access', 40], ['page', 1210.6]], reads)).toBe(
			'Slow page /: settings 3 ms, access 40 ms, page 1211 ms (library 1180 ms, answers 90 ms)'
		);
		expect(slowPageLine('/', [['page', 1500]], new Map())).toBe('Slow page /: page 1500 ms');
	});
});
