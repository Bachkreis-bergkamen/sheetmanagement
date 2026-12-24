import { getArchiveIndex } from './archive-index.ts';
import { isDemo } from './env.ts';
import { readCalendarAhead } from './schedule.ts';

let started = false;

/**
 * On a new Worker instance's first page (#187): starts reading the archive index and the calendar
 * from the cache while the hook waits for the settings and the sign-in, so the page finds them
 * instead of only then asking. Members open the app now and then, so many of their visits meet a
 * new instance. Only the raw values: what's built from them depends on the settings.
 * A failed read is reported by whoever needs it.
 */
export function readAhead(): void {
	if (started || isDemo()) return;
	started = true;
	void (async () => getArchiveIndex())().catch(() => {});
	void readCalendarAhead().catch(() => {});
}
