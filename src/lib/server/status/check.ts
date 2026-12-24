import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { CacheMissError } from '#lib/server/cache.ts';
import { GoogleApiError } from '#lib/server/google/client.ts';
import { NotConfiguredError } from '#lib/server/services.ts';

/** One line of the status page (/einstellungen/status): how a part of the app is doing. */
export type CheckState = 'ok' | 'error' | 'missing';

export interface Check {
	state: CheckState;
	/** Short facts shown when the check passed. */
	details: string[];
	/** What went wrong, in plain words. */
	problem?: string;
	/** What to do about it. */
	hint?: string;
	/** Another word for the state than "Verbunden", "Fehler" … */
	pill?: string;
	/** A page with more, e.g. the changes on GitHub. */
	link?: { href: string; label: string };
}

/** A failed check in plain words: not set up, not shared with the service account, or the error itself. */
export function describeError(error: unknown, what: string, serviceAccountEmail?: string): Check {
	if (error instanceof NotConfiguredError) {
		return { state: 'missing', details: [], problem: t.messages.notSet(error.variable) };
	}
	if (error instanceof CacheMissError) {
		return { state: 'missing', details: [], problem: t.status.indexNotBuilt };
	}
	if (error instanceof GoogleApiError && (error.status === 403 || error.status === 404)) {
		return {
			state: 'error',
			details: [],
			problem: t.status.noAccess(what, error.status),
			hint: serviceAccountEmail ? t.status.shareWith(what, serviceAccountEmail) : t.status.checkShare
		};
	}
	return { state: 'error', details: [], problem: error instanceof Error ? error.message : String(error) };
}

export const dateTime = new Intl.DateTimeFormat(config.locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: config.timeZone });
export const dateOnly = new Intl.DateTimeFormat(config.locale, { dateStyle: 'medium', timeZone: 'UTC' });
