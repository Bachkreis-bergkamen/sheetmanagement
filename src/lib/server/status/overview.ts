import { daysBefore, SHOWN_DAYS } from '#lib/page-counts.ts';
import { getStore } from '#lib/server/db/index.ts';
import { canConnectDrive, driveAccount } from '#lib/server/drive-account.ts';
import { extras } from '#lib/server/extras.ts';
import { JOB_NAMES } from '#lib/server/jobs/index.ts';
import { today } from '#lib/server/members.ts';
import { driveWriteEnabled } from '#lib/server/services.ts';
import { vitalRows } from '#lib/vitals/vitals.ts';
import { dataCheck, errorsCheck, jobsCheck, lookCheck, mailCheck, pushCheck, signInCheck, storeCheck, versionCheck } from './app-checks.ts';
import { googleChecks } from './google-checks.ts';

/** Everything /einstellungen/status shows: the checks, the connected accounts, page counts and speed. */
export async function statusOverview(url: URL, canAct: boolean) {
	const store = getStore();
	const since = daysBefore(today(), SHOWN_DAYS);
	const uploads = driveWriteEnabled() && canConnectDrive();
	// None needs another's answer, so they run side by side: one after the other, every one added its wait to the page.
	const [{ account, drive, calendar }, data, mail, jobs, storage, errors, push, version, uploader, pages, vitals, extra] = await Promise.all([
		googleChecks(),
		dataCheck(),
		mailCheck(),
		jobsCheck(),
		storeCheck(),
		errorsCheck(),
		pushCheck(),
		versionCheck(),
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
		checks: {
			account,
			drive,
			calendar,
			data,
			signIn: signInCheck(url.origin),
			look: lookCheck(),
			jobs,
			store: storage,
			errors,
			push,
			mail: mail.check,
			version
		},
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
