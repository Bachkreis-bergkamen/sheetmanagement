import * as t from '#lib/i18n/texts.ts';
import { getArchiveIndex } from '#lib/server/archive-index.ts';
import { listEvents } from '#lib/server/google/calendar.ts';
import { driveWriteEnabled, getGoogle, requireSetting } from '#lib/server/services.ts';
import { dateOnly, dateTime, describeError, type Check } from './check.ts';

/** The service account, and through it the Drive archive and the calendar, which wait for it. */
export async function googleChecks(): Promise<{ account: Check; drive: Check; calendar: Check }> {
	const { check: account, email } = await accountCheck();
	if (account.state !== 'ok') {
		const skipped: Check = { state: 'missing', details: [], problem: t.status.accountFirst };
		return { account, drive: skipped, calendar: skipped };
	}
	const [drive, calendar] = await Promise.all([driveCheck(email), calendarCheck(email)]);
	return { account, drive, calendar };
}

async function accountCheck(): Promise<{ check: Check; email?: string }> {
	let serviceAccountEmail: string | undefined;
	try {
		const { client, serviceAccountEmail: email } = getGoogle();
		serviceAccountEmail = email;
		// A cheap call that proves the key works: the token request itself.
		await client.request('https://www.googleapis.com/drive/v3/about', { params: { fields: 'user(emailAddress)' } });
		return { check: { state: 'ok', details: [t.status.serviceAccount(email), t.status.driveAccess(driveWriteEnabled())] }, email };
	} catch (error) {
		const check = describeError(error, t.status.what.account, serviceAccountEmail);
		if (check.state === 'error') check.hint = t.status.keyHint;
		return { check };
	}
}

async function driveCheck(serviceAccountEmail?: string): Promise<Check> {
	try {
		const result = await getArchiveIndex();
		const index = result.value;
		const files = index.pieces.reduce((sum, piece) => sum + piece.files.length, 0);
		const categories = [...new Set(index.pieces.map((p) => p.category).filter(Boolean))];
		return {
			state: 'ok',
			details: [
				t.status.archiveCounts(index.pieces.length, files),
				...(categories.length ? [t.status.categories(categories.join(', '))] : []),
				...(index.programs.length
					? [t.status.programs(index.programs.map((program) => `${program} (${index.pieces.filter((p) => p.programs?.includes(program)).length})`).join(', '))]
					: []),
				t.status.indexed(dateTime.format(new Date(result.storedAt)), result.source === 'fresh', index.requestCount)
			]
		};
	} catch (error) {
		return describeError(error, t.status.what.drive, serviceAccountEmail);
	}
}

async function calendarCheck(serviceAccountEmail?: string): Promise<Check> {
	try {
		const { client } = getGoogle();
		const from = new Date();
		const to = new Date(from.getTime() + 120 * 24 * 60 * 60 * 1000);
		const events = await listEvents(client, requireSetting('CALENDAR_ID'), { from, to });
		const next = events[0];
		return {
			state: 'ok',
			details: [
				t.status.events(events.length),
				...(next
					? [
							t.status.nextEvent(
								next.title,
								next.allDay ? dateOnly.format(new Date(next.start)) : dateTime.format(new Date(next.start))
							)
						]
					: [])
			]
		};
	} catch (error) {
		return describeError(error, t.status.what.calendar, serviceAccountEmail);
	}
}
