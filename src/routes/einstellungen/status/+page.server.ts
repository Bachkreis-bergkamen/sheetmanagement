import { error, fail, redirect } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { getArchiveIndex } from '#lib/server/archive-index.ts';
import { CacheMissError } from '#lib/server/cache.ts';
import { getStore } from '#lib/server/db/index.ts';
import { disconnectDrive } from '#lib/server/drive-account.ts';
import { isDemo } from '#lib/server/env.ts';
import { isJobName, runJob } from '#lib/server/jobs/index.ts';
import { disconnectMail } from '#lib/server/mail/index.ts';
import { statusOverview } from '#lib/server/status/overview.ts';
import type { Actions, PageServerLoad } from './$types';

/** Manual refreshes are ignored when the index is younger than this, to protect API and KV quotas. */
const MIN_REFRESH_AGE_MS = 60 * 1000;

/**
 * Whether the buttons that change something (jobs, error log, accounts) may be used: by an admin,
 * or by anyone in the demo. While sign-in is off nobody can be told apart, so only the read-only
 * page stays open (#469).
 */
const canAct = (locals: App.Locals) => locals.auth === 'on' || isDemo();

function requireActing(locals: App.Locals) {
	if (locals.auth === 'off' && !isDemo()) error(403, t.status.signInFirst);
}

/** The checks are in src/lib/server/status (#483). */
export const load: PageServerLoad = ({ url, locals }) => statusOverview(url, canAct(locals));

export const actions: Actions = {
	/**
	 * "Archiv neu einlesen": reads it all, not just Drive's list of changes, and builds it when the
	 * cron job hasn't yet. A POST that redirects back, so reloading the page doesn't read it again (#470).
	 */
	refresh: async ({ locals }) => {
		// A full read of Drive: like the other buttons, not for anyone while sign-in is off (#469).
		requireActing(locals);
		const result = await getArchiveIndex().catch((cause) => {
			if (cause instanceof CacheMissError) return undefined;
			throw cause;
		});
		if (!result || Date.now() - result.storedAt > MIN_REFRESH_AGE_MS) await getArchiveIndex({ force: true, full: true });
		redirect(303, '/einstellungen/status');
	},

	/** Forgets the account that sends email (#123); Google keeps the permission until it's removed there too. */
	disconnectMail: async ({ locals }) => {
		requireActing(locals);
		await disconnectMail();
		return { mailDisconnected: true };
	},

	/** Forgets the account new uploads belong to (#193). */
	disconnectDrive: async ({ locals }) => {
		requireActing(locals);
		await disconnectDrive();
		return { driveDisconnected: true };
	},

	/** Empties the error log (#191) once the errors in it are dealt with. */
	clearErrors: async ({ locals }) => {
		requireActing(locals);
		await getStore().pruneErrors(0);
		return { errorsCleared: true };
	},

	/** Starts a job by hand (#160), e.g. to try it after a deploy or in the demo. */
	runJob: async ({ request, locals }) => {
		requireActing(locals);
		const name = String((await request.formData()).get('job') ?? '');
		if (!isJobName(name)) return fail(400);
		const run = await runJob(name, false);
		return { job: name, ok: run.ok, summary: run.summary };
	}
};
