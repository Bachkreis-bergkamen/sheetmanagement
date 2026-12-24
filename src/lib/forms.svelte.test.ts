import { describe, expect, it } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { errorText } from './forms.svelte.ts';

describe('what a form says when a save ended in an error', () => {
	it('gives the reason of a refused save, since the same again would be refused too', () => {
		expect(errorText(409, { message: t.common.sheetChanged })).toBe(t.common.sheetChanged);
	});

	it('says it is still being saved when a 409 has no reason', () => {
		expect(errorText(409, undefined)).toBe(t.common.stillSaving);
	});

	it('says to try again for everything else, never the technical message', () => {
		expect(errorText(503, { message: 'upstream' })).toBe(t.common.saveUnavailable);
		expect(errorText(500, { message: 'Internal Error' })).toBe(t.common.saveFailed);
		expect(errorText(undefined, new TypeError('Failed to fetch'))).toBe(t.common.saveFailed);
	});
});
