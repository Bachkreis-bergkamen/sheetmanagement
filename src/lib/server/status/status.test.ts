import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { LAYOUT } from '#lib/repertoire/sheet.ts';
import { CacheMissError } from '#lib/server/cache.ts';
import { GoogleApiError } from '#lib/server/google/client.ts';

/** The checks on /einstellungen/status (#483): when a part of the app counts as working, broken or not set up. */

const HOUR = 60 * 60 * 1000;
const store = { kind: 'd1', readData: vi.fn(), schemaVersion: vi.fn(), errorLog: vi.fn(), allPush: vi.fn(), mailOptOuts: vi.fn() };
const google = { get: vi.fn(), archive: vi.fn(), events: vi.fn() };
const auth = { value: {} as object };
const runs = { value: {} as Record<string, object> };
const mail = { account: null as object | null, error: null as string | null };
const push = { ready: true };
const fresh = vi.fn();

vi.mock('#lib/server/env.ts', async (actual) => ({ ...(await actual<object>()), isDemo: () => false }));
vi.mock('#lib/server/db/index.ts', () => ({ getStore: () => store }));
vi.mock('#lib/server/auth/index.ts', () => ({ authConfig: () => auth.value }));
vi.mock('#lib/server/archive-index.ts', () => ({ getArchiveIndex: () => google.archive() }));
vi.mock('#lib/server/google/calendar.ts', () => ({ listEvents: () => google.events() }));
vi.mock('#lib/server/services.ts', async (actual) => ({ ...(await actual<object>()), getGoogle: () => google.get(), requireSetting: () => 'kalender', driveWriteEnabled: () => false }));
vi.mock('#lib/server/repertoire.ts', () => ({ getRepertoire: async () => ({ ok: true, repertoire: { pieces: [1, 2], concerts: [1], problems: [] } }) }));
vi.mock('#lib/server/jobs/errors.ts', () => ({ KEEP_ERRORS_DAYS: 30 }));
vi.mock('#lib/server/jobs/index.ts', () => ({ isJobOn: () => true, JOB_NAMES: ['warm', 'backup'], JOBS: { warm: { everyMinutes: 10 }, backup: { everyMinutes: 7 * 24 * 60 } }, lastRuns: async () => runs.value }));
vi.mock('#lib/server/mail/index.ts', () => ({ mailAccount: async () => mail.account, mailError: async () => mail.error }));
vi.mock('#lib/server/push/index.ts', () => ({ pushReady: () => push.ready }));
vi.mock('#lib/server/version-check.ts', () => ({ freshness: () => fresh() }));
vi.mock('#lib/version.ts', () => ({ APP_COMMIT: 'abc1234', versionLabel: () => '1.0', versionUrl: () => 'https://github.com/x' }));

const { googleChecks } = await import('./google-checks.ts');
const { dataCheck, errorsCheck, jobsCheck, mailCheck, pushCheck, signInCheck, storeCheck, versionCheck } = await import('./app-checks.ts');

/** The three Google checks, once each has answered. */
async function google3() {
	const { account, drive, calendar } = googleChecks();
	return { account: await account, drive: await drive, calendar: await calendar };
}

const signInOn = { mode: 'on', problems: [] as string[], bootstrapAdmins: ['vera@example.org'], sessionSecret: 'x' };
const utc = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

beforeEach(() => {
	vi.clearAllMocks();
	auth.value = signInOn;
	runs.value = {};
	Object.assign(mail, { account: null, error: null });
	push.ready = true;
	google.get.mockReturnValue({ client: { request: async () => ({}) }, serviceAccountEmail: 'dienst@example.org' });
	google.archive.mockResolvedValue({ value: { pieces: [{ files: [1, 2], category: 'Klassik', programs: ['Herbst'] }], programs: ['Herbst'], requestCount: 3 }, storedAt: Date.now(), source: 'fresh' });
	google.events.mockResolvedValue([{ title: 'Probe', start: '2026-12-29T19:00:00Z', allDay: false }]);
	store.mailOptOuts.mockResolvedValue(new Set());
});

describe('Google', () => {
	it('is fine when the account, the archive and the calendar answer', async () => {
		const checks = await google3();
		expect(Object.values(checks).map((check) => check.state)).toEqual(['ok', 'ok', 'ok']);
		expect(checks.drive.details).toContain(t.status.archiveCounts(1, 2));
		expect(checks.calendar.details).toContain(t.status.events(1));
	});

	it('asks neither the archive nor the calendar without a working account', async () => {
		google.get.mockImplementation(() => {
			throw new Error('kaputter Schlüssel');
		});
		const checks = await google3();
		expect(checks.account).toMatchObject({ state: 'error', problem: 'kaputter Schlüssel', hint: t.status.keyHint });
		expect(checks.drive).toMatchObject({ state: 'missing', problem: t.status.accountFirst });
		expect(google.archive).not.toHaveBeenCalled();
		expect(google.events).not.toHaveBeenCalled();
	});

	it('shows the account while the archive and the calendar are still being asked (#634)', async () => {
		google.archive.mockReturnValue(new Promise(() => {}));
		const checks = googleChecks();
		expect((await checks.account).state).toBe('ok');
		expect((await checks.calendar).state).toBe('ok');
	});

	it('says whom to share with, and that an archive not read yet is no error', async () => {
		google.events.mockRejectedValue(new GoogleApiError(404, 'Not found', 'https://calendar'));
		google.archive.mockRejectedValue(new CacheMissError('archiv'));
		const { drive, calendar } = await google3();
		expect(calendar).toMatchObject({ state: 'error', hint: expect.stringContaining('dienst@example.org') });
		expect(drive).toMatchObject({ state: 'missing', problem: t.status.indexNotBuilt });
	});
});

describe('the data', () => {
	const tables = (...without: string[]) => Object.fromEntries(Object.keys(LAYOUT).filter((key) => !without.includes(key)).map((key) => [key, []]));

	it('needs the repertoire, and works without the access tables but says so', async () => {
		store.readData.mockResolvedValue(tables());
		expect(await dataCheck()).toEqual({ state: 'ok', details: [t.status.sheetCounts(2, 1)] });
		store.readData.mockResolvedValue(tables('pieces'));
		expect(await dataCheck()).toMatchObject({ state: 'missing', problem: t.status.missingTabs(LAYOUT.pieces.tab) });
		store.readData.mockResolvedValue(tables('rights'));
		expect(await dataCheck()).toMatchObject({ state: 'ok', problem: t.status.accessTabsMissing(LAYOUT.rights.tab) });
	});

	it('shows why the database fails, and that its tables are missing', async () => {
		store.schemaVersion.mockResolvedValueOnce(12);
		expect((await storeCheck()).state).toBe('ok');
		store.schemaVersion.mockResolvedValueOnce(null);
		expect((await storeCheck()).state).toBe('missing');
		store.schemaVersion.mockRejectedValueOnce(new Error('D1 weg'));
		expect(await storeCheck()).toMatchObject({ state: 'error', problem: expect.stringContaining('D1 weg') });
	});
});

describe('sign-in, notices and mail', () => {
	it('tells sign-in turned off from sign-in not set up', () => {
		expect(signInCheck('https://noten.example')).toMatchObject({ state: 'ok', details: [t.status.redirectUri('https://noten.example/auth/callback'), t.status.bootstrapAdmins(1)] });
		auth.value = { mode: 'off', reason: 'disabled' };
		expect(signInCheck('x').state).toBe('error');
		auth.value = { mode: 'off', reason: 'not-set-up' };
		expect(signInCheck('x').state).toBe('missing');
	});

	it('counts devices, also when they can’t be read', async () => {
		store.allPush.mockResolvedValueOnce([1, 2]);
		expect((await pushCheck()).details).toEqual([t.status.pushOn(2)]);
		store.allPush.mockRejectedValueOnce(new Error('D1 weg'));
		expect((await pushCheck()).details).toEqual([t.status.pushOn(0)]);
		push.ready = false;
		expect((await pushCheck()).state).toBe('missing');
	});

	it('says when Google took the mail account’s permission back', async () => {
		expect(await mailCheck()).toMatchObject({ connected: false, canConnect: true, check: { state: 'missing' } });
		mail.account = { email: 'post@example.org', connectedAt: '2026-12-01T10:00:00Z', origin: 'https://noten.example' };
		expect(await mailCheck()).toMatchObject({ connected: true, check: { state: 'ok' } });
		mail.error = 'revoked';
		expect(await mailCheck()).toMatchObject({ connected: true, check: { state: 'error', problem: t.email.revoked } });
	});
});

describe('errors, jobs and the version', () => {
	it('is alarmed by an error of the last day, not by an older one', async () => {
		const group = { count: 2, source: 'server', place: '/stuecke', message: 'weg' };
		store.errorLog.mockResolvedValueOnce([]);
		expect(await errorsCheck()).toMatchObject({ state: 'ok', pill: '0' });
		store.errorLog.mockResolvedValueOnce([{ ...group, lastAt: utc(Date.now() - 48 * HOUR) }]);
		expect(await errorsCheck()).toMatchObject({ state: 'ok', pill: '1', problem: undefined });
		store.errorLog.mockResolvedValueOnce([{ ...group, lastAt: utc(Date.now() - HOUR) }]);
		expect(await errorsCheck()).toMatchObject({ state: 'error', problem: t.status.errorsRecent(1) });
		store.errorLog.mockRejectedValueOnce(new Error('D1 weg'));
		expect((await errorsCheck()).state).toBe('error');
	});

	it('notices a failed job and a trigger that stopped, but not a run by hand alone', async () => {
		const run = (hoursAgo: number, more = {}) => ({ ok: true, summary: 'fertig', at: Date.now() - hoursAgo * HOUR, ms: 5, auto: true, ...more });
		expect((await jobsCheck()).state).toBe('missing');
		runs.value = { warm: run(0.1), backup: run(0.5) };
		expect(await jobsCheck()).toMatchObject({ state: 'ok', problem: undefined });
		runs.value = { warm: run(0.1), backup: run(0.5, { ok: false, summary: 'Drive voll' }) };
		expect(await jobsCheck()).toMatchObject({ state: 'error', problem: expect.stringContaining('Drive voll') });
		// Hours without the trigger firing, however seldom the other jobs run.
		runs.value = { warm: run(4) };
		expect(await jobsCheck()).toMatchObject({ state: 'error', hint: t.status.jobsStaleHint });
		runs.value = { warm: run(0.1, { auto: false }) };
		expect(await jobsCheck()).toMatchObject({ state: 'missing', hint: t.status.jobsNeverHint });
	});

	it('offers an update only when GitHub has a newer version', async () => {
		fresh.mockResolvedValueOnce({ behind: 3, url: 'https://github.com/x/compare' });
		expect(await versionCheck()).toMatchObject({ state: 'missing', problem: t.status.versionBehind(3), link: { href: 'https://github.com/x/compare' } });
		fresh.mockResolvedValueOnce({ behind: 0, ahead: 0 });
		expect(await versionCheck()).toMatchObject({ state: 'ok', pill: t.status.versionCurrent });
		// GitHub didn't answer: unknown is no problem of the app.
		fresh.mockResolvedValueOnce(null);
		expect((await versionCheck()).state).toBe('ok');
	});
});
