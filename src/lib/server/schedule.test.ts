import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleApiError } from './google/client.ts';

/** What a refused write to the calendar turns into: a reason for whoever saved, and an entry in the error log. */

const send = vi.fn();
const recordError = vi.fn(async () => {});
vi.mock('./env.ts', () => ({ appEnv: () => ({}), runInBackground: () => {} }));
vi.mock('./errors.ts', async (original) => ({ ...(await original<typeof import('./errors.ts')>()), recordError }));
vi.mock('./services.ts', () => ({
	NotConfiguredError: class extends Error {},
	calendarWriteEnabled: () => true,
	requireSetting: () => 'cal',
	getGoogle: () => ({ client: { request: send } })
}));

const { changeCalendarEvent } = await import('./schedule.ts');
const change = { summary: 'Fest', location: '' };

describe('a write the calendar refuses', () => {
	beforeEach(() => {
		recordError.mockClear();
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it.each([
		[400, { reason: 'rejected', detail: '400: Invalid Value' }],
		[403, { reason: 'refused' }],
		[503, { reason: 'failed' }]
	])('says why after a %i, and logs it', async (status, result) => {
		send.mockRejectedValue(new GoogleApiError(status, 'Invalid Value', 'https://example.test'));
		expect(await changeCalendarEvent('e', change)).toEqual({ ok: false, ...result });
		expect(recordError).toHaveBeenCalledWith(expect.objectContaining({ place: 'calendar-write', status }));
	});
});
