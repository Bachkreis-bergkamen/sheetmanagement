import { daysBefore } from '#lib/days.ts';
import { SHOWN_DAYS } from '#lib/page-counts.ts';
import { getStore } from '#lib/server/db/index.ts';
import { canConnectDrive, driveAccount } from '#lib/server/drive-account.ts';
import { extras } from '#lib/server/extras.ts';
import { JOB_NAMES } from '#lib/server/jobs/index.ts';
import { today } from '#lib/server/members.ts';
import { driveWriteEnabled } from '#lib/server/services.ts';
import { vitalRows } from '#lib/vitals/vitals.ts';
import { copyCheck, dataCheck, errorsCheck, jobsCheck, lookCheck, mailCheck, pushCheck, signInCheck, storeCheck, versionCheck } from './app-checks.ts';
import type { Check } from './check.ts';
import { googleChecks } from './google-checks.ts';

/** A check on its way to the page; one that fails says so in its own row instead of failing the page. */
const settled = (check: Promise<Check>): Promise<Check> =>
	check.catch((error) => ({ state: 'error', details: [], problem: error instanceof Error ? error.message : String(error) }));

/**
 * Everything /einstellungen/status shows: the checks, the connected accounts, page counts and speed.
 * The checks are promises the page fills in one by one (#634): Google and GitHub may take seconds.
 */
export async function statusOverview(url: URL, canAct: boolean) {
	const store = getStore();
	const since = daysBefore(today(), SHOWN_DAYS);
	const uploads = driveWriteEnabled() && canConnectDrive();
	const { account, drive, calendar } = googleChecks();
	const checks = {
		account: settled(account),
		drive: settled(drive),
		calendar: settled(calendar),
		data: settled(dataCheck()),
		signIn: signInCheck(url.origin),
		look: lookCheck(),
		jobs: settled(jobsCheck()),
		store: settled(storeCheck()),
		copy: settled(copyCheck()),
		errors: settled(errorsCheck()),
		push: settled(pushCheck()),
		version: settled(versionCheck())
	};
	// What the page's frame needs, each one a read of the app's own database, side by side.
	const [mail, uploader, pages, vitals, extra] = await Promise.all([
		mailCheck(),
		uploads ? driveAccount() : null,
		// How often each page was opened lately, per role (#185): for the page audit.
		store.pageCounts(since).catch(() => null),
		// How fast pages are on members' devices (#187): p75 per route and kind of device.
		store
			.vitals(since)
			.then(vitalRows)
			.catch(() => null),
		extras()
	]);
	return {
		checks: { ...checks, mail: mail.check },
		mail: { connected: mail.connected, canConnect: mail.canConnect, result: url.searchParams.get('mail') },
		// The account new uploads belong to (#193); only with DRIVE_WRITE, where uploading exists.
		drive: uploads ? { account: uploader, result: url.searchParams.get('drive') } : null,
		jobs: JOB_NAMES,
		canAct,
		pages,
		vitals,
		extras: extra
	};
}
