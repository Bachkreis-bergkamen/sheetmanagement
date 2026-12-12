import { describe, expect, it } from 'vitest';
import { penStatus } from './pen-status.ts';

const calm = { refused: false, saving: 'idle' as const, fullness: 0, shared: false };

describe('penStatus', () => {
	it('says first that the page is full', () => {
		expect(penStatus({ ...calm, refused: true, saving: 'failed', fullness: 1 })).toBe('pageFull');
	});

	it('then how saving goes, before the page filling up', () => {
		expect(penStatus({ ...calm, saving: 'saving', fullness: 0.9 })).toBe('saving');
		expect(penStatus({ ...calm, saving: 'failed', fullness: 0.9 })).toBe('failed');
		expect(penStatus({ ...calm, saving: 'queued', fullness: 0.9 })).toBe('queued');
	});

	it('warns of a nearly full page before saying it saved', () => {
		expect(penStatus({ ...calm, saving: 'saved', fullness: 0.81 })).toBe('nearlyFull');
		expect(penStatus({ ...calm, saving: 'saved', fullness: 0.8 })).toBe('saved');
	});

	it('otherwise says who sees the marks', () => {
		expect(penStatus(calm)).toBe('private');
		expect(penStatus({ ...calm, shared: true })).toBe('sharedNote');
	});
});
