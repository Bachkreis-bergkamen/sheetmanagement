import { demoClient } from './demo/backend.ts';
import { DEMO_IDS } from './demo/data.ts';
import { appEnv, isDemo } from './env.ts';
import { createTokenProvider, parseServiceAccountKey, scopesFor } from './google/auth.ts';
import { GoogleClient } from './google/client.ts';
import { switchedOn } from '#lib/text.ts';

export class NotConfiguredError extends Error {
	constructor(readonly variable: string) {
		super(`${variable} is not set`);
		this.name = 'NotConfiguredError';
	}
}

let google: { json: string; scopes: string; client: GoogleClient; email: string } | null = null;

/**
 * Whether the app may change files in Drive (DRIVE_WRITE=true). Off by default: reading needs
 * no more. The demo's Drive is in memory, so renaming and placeholders can be tried there.
 */
export function driveWriteEnabled(): boolean {
	if (isDemo()) return true;
	return switchedOn(appEnv().DRIVE_WRITE);
}

/**
 * Whether the app may add events to the calendar (CALENDAR_WRITE=true): asks Google for the
 * calendar.events scope, and needs the calendar shared with the service account with "Make
 * changes to events". Off by default. The demo's calendar is in memory, so it's always on there.
 */
export function calendarWriteEnabled(): boolean {
	if (isDemo()) return true;
	return switchedOn(appEnv().CALENDAR_WRITE);
}

/** The Google client for this deployment. Token caching lives as long as the Worker instance. */
export function getGoogle(): { client: GoogleClient; serviceAccountEmail: string } {
	if (isDemo()) return { client: demoClient(), serviceAccountEmail: 'demo@example.org' };
	const json = appEnv().GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
	if (!json) throw new NotConfiguredError('GOOGLE_SERVICE_ACCOUNT_JSON');
	const scopes = scopesFor({ drive: driveWriteEnabled(), calendar: calendarWriteEnabled() });
	if (google?.json !== json || google.scopes !== scopes.join(' ')) {
		const key = parseServiceAccountKey(json);
		const tokens = createTokenProvider(key, scopes);
		google = { json, scopes: scopes.join(' '), client: new GoogleClient(tokens), email: key.client_email };
	}
	return { client: google.client, serviceAccountEmail: google.email };
}

export function requireSetting(
	name: 'CALENDAR_ID' | 'DRIVE_ARCHIVE_FOLDER_ID' | 'DRIVE_CURRENT_PROGRAM_FOLDER_ID'
): string {
	if (isDemo()) return { CALENDAR_ID: DEMO_IDS.calendar, DRIVE_ARCHIVE_FOLDER_ID: DEMO_IDS.archive, DRIVE_CURRENT_PROGRAM_FOLDER_ID: DEMO_IDS.program }[name];
	const value = appEnv()[name]?.trim();
	if (!value) throw new NotConfiguredError(name);
	return value;
}

/**
 * Current-programme folders: DRIVE_CURRENT_PROGRAM_FOLDER_ID, one id or several separated
 * by commas (or full folder links). Optional.
 */
export function programFolderIds(): string[] {
	if (isDemo()) return [DEMO_IDS.program];
	return (appEnv().DRIVE_CURRENT_PROGRAM_FOLDER_ID ?? '')
		.split(/[,;\s]+/)
		.map((value) => value.match(/folders\/([\w-]+)/)?.[1] ?? value)
		.filter((id) => /^[\w-]{10,}$/.test(id));
}
