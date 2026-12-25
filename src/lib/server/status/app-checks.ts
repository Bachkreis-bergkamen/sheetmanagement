import { ACCESS_TABS } from '#lib/access/access.ts';
import { contrast } from '#lib/branding.ts';
import { config } from '#lib/config/index.ts';
import { FEATURES } from '#lib/features.ts';
import * as t from '#lib/i18n/texts.ts';
import { LAYOUT, REPERTOIRE_TABS, type TabKey } from '#lib/repertoire/sheet.ts';
import { authConfig } from '#lib/server/auth/index.ts';
import { getStore } from '#lib/server/db/index.ts';
import { appEnv, features, isDemo, orchestra, unknownFeatures } from '#lib/server/env.ts';
import { KEEP_ERRORS_DAYS } from '#lib/server/jobs/errors.ts';
import { isJobOn, JOB_NAMES, JOBS, lastRuns, type JobName } from '#lib/server/jobs/index.ts';
import { mailAccount, mailError } from '#lib/server/mail/index.ts';
import { copySettings, copyStatus, REMIND_AFTER_DAYS } from '#lib/server/outside-copy/index.ts';
import { pushReady } from '#lib/server/push/index.ts';
import { getRepertoire } from '#lib/server/repertoire.ts';
import { freshness } from '#lib/server/version-check.ts';
import { APP_COMMIT, versionLabel, versionUrl } from '#lib/version.ts';
import { dateOnly, dateTime, type Check } from './check.ts';

/** The parts of the app itself on the status page: data, sign-in, look, version, store, errors, notices, mail and jobs. */

/** The repertoire's tables in D1; without the access tabs it works, only sign-in needs them. */
export async function dataCheck(): Promise<Check> {
	try {
		const tabs = new Set(Object.keys(await getStore().readData()));
		const missing = (keys: readonly TabKey[]) => keys.filter((key) => !tabs.has(key)).map((key) => LAYOUT[key].tab);
		const missingRepertoire = missing(REPERTOIRE_TABS);
		if (missingRepertoire.length) {
			return { state: 'missing', details: [], problem: t.status.missingTabs(missingRepertoire.join(', ')), hint: t.status.setupHint };
		}
		const result = await getRepertoire();
		if (!result.ok) return { state: 'error', details: [], problem: t.status.sheetUnreadable };
		const { pieces, concerts, problems } = result.repertoire;
		const missingAccess = missing(ACCESS_TABS);
		return {
			state: 'ok',
			details: [t.status.sheetCounts(pieces.length, concerts.length), ...(problems.length ? [t.status.sheetProblems(problems.length)] : [])],
			...(missingAccess.length ? { problem: t.status.accessTabsMissing(missingAccess.join(', ')), hint: t.status.setupHint } : {})
		};
	} catch (error) {
		return { state: 'error', details: [], problem: error instanceof Error ? error.message : String(error) };
	}
}

/** Sign-in: off, missing, or on with the redirect address to register. */
export function signInCheck(origin: string): Check {
	const auth = authConfig();
	if (auth.mode === 'off') {
		return auth.reason === 'disabled'
			? { state: 'error', details: [], problem: t.status.signInDisabled, hint: t.status.signInDisabledHint }
			: { state: 'missing', details: [], problem: t.status.signInMissing, hint: t.status.signInMissingHint };
	}
	return {
		state: auth.problems.length ? 'error' : 'ok',
		details: [t.status.redirectUri(`${origin}/auth/callback`), t.status.bootstrapAdmins(auth.bootstrapAdmins.length)],
		problem: auth.problems.join(' ') || undefined
	};
}

/** The deployment's colours with their contrast (#75) and the parts of the app that are off (#134). */
export function lookCheck(): Check {
	const { colours, badAccent, presetLight } = orchestra();
	const ratio = (value: number) => new Intl.NumberFormat(config.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
	const off = FEATURES.filter((feature) => !features()[feature]).map((feature) => t.features[feature]);
	const unknown = unknownFeatures();
	const problems = [
		...(badAccent ? [t.status.badAccent(appEnv().ORCHESTRA_ACCENT?.trim() ?? '')] : []),
		...(unknown.length ? [t.status.unknownFeatures(unknown.join(', '))] : [])
	];
	return {
		state: problems.length ? 'error' : 'ok',
		details: [
			presetLight
				? t.status.accentPreset(colours.dark, ratio(contrast(colours.dark, '#0b0b0a')))
				: t.status.accent(colours.light, ratio(contrast(colours.light, '#f4f4f1')), colours.dark, ratio(contrast(colours.dark, '#0b0b0a'))),
			...((colours.adjusted.light && !presetLight) || colours.adjusted.dark ? [t.status.accentAdjusted] : []),
			off.length ? t.status.featuresOff(off.join(', ')) : t.status.allFeatures
		],
		problem: problems.join(' ') || undefined,
		hint: unknown.length ? t.status.featuresHint : undefined
	};
}

/** Which version runs, and whether GitHub has a newer one (#206). */
export async function versionCheck(): Promise<Check> {
	const running = t.status.versionRunning(versionLabel());
	const link = { href: versionUrl(), label: 'GitHub' };
	if (!APP_COMMIT) return { state: 'missing', pill: '–', details: [running], problem: t.status.versionNoCommit, link };
	const fresh = await freshness(APP_COMMIT);
	if (!fresh) return { state: 'ok', pill: '–', details: [running, t.status.versionUnchecked], link };
	if (fresh.behind) {
		return {
			state: 'missing',
			pill: t.status.versionUpdate,
			details: [running],
			problem: t.status.versionBehind(fresh.behind),
			hint: t.status.versionBehindHint,
			link: { href: fresh.url, label: 'GitHub' }
		};
	}
	return {
		state: 'ok',
		pill: t.status.versionCurrent,
		details: [running, fresh.ahead ? t.status.versionAhead(fresh.ahead) : t.status.versionUpToDate],
		link
	};
}

/** Where the app keeps what it writes itself (#161), and its schema version. */
export async function storeCheck(): Promise<Check> {
	const store = getStore();
	if (store.kind === 'memory') {
		return isDemo()
			? { state: 'ok', details: [t.status.storeDemo] }
			: { state: 'missing', details: [], problem: t.status.storeMemory, hint: t.status.storeMemoryHint };
	}
	try {
		const version = await store.schemaVersion();
		if (!version) return { state: 'missing', details: [], problem: t.status.storeNoSchema, hint: t.status.storeNoSchemaHint };
		return { state: 'ok', details: [t.status.storeD1(version)] };
	} catch (error) {
		return { state: 'error', details: [], problem: t.status.storeFailed(error instanceof Error ? error.message : String(error)) };
	}
}

/** Errors on the server and in members' browsers by kind (#191); recent ones are a problem. */
export async function errorsCheck(): Promise<Check> {
	const log = await getStore()
		.errorLog(KEEP_ERRORS_DAYS)
		.catch(() => null);
	if (!log) return { state: 'error', details: [], problem: t.status.storeFailed('') };
	if (!log.length) return { state: 'ok', pill: '0', details: [t.status.errorsNone(KEEP_ERRORS_DAYS)] };
	const dayAgo = new Date(Date.now() - 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
	const recent = log.filter((group) => group.lastAt >= dayAgo).length;
	return {
		state: recent ? 'error' : 'ok',
		pill: String(log.length),
		details: log
			.slice(0, 10)
			.map((group) => t.status.errorLine(group.count, t.status.errorSources[group.source], group.place, group.message, dateTime.format(new Date(`${group.lastAt.replace(' ', 'T')}Z`)))),
		problem: recent ? t.status.errorsRecent(recent) : undefined,
		hint: t.status.errorsHint
	};
}

/** Whether notifications can be sent (#157), and to how many devices. */
export async function pushCheck(): Promise<Check> {
	if (!pushReady()) return { state: 'missing', details: [], problem: t.status.pushMissing, hint: t.status.pushMissingHint };
	const devices = await getStore()
		.allPush()
		.catch(() => []);
	return { state: 'ok', details: [t.status.pushOn(devices.length)] };
}

/** The account that sends sign-in links and reminders by email (#123). */
export async function mailCheck(): Promise<{ check: Check; connected: boolean; canConnect: boolean }> {
	const auth = authConfig();
	const canConnect = auth.mode === 'on' && !auth.problems.length && !isDemo();
	if (!canConnect) return { check: { state: 'missing', details: [], problem: t.email.notConnected, hint: isDemo() ? undefined : t.email.needsSignIn }, connected: false, canConnect };
	const account = await mailAccount();
	if (!account) return { check: { state: 'missing', details: [], problem: t.email.notConnected, hint: t.email.connectHint }, connected: false, canConnect };
	const [lastError, optOut] = await Promise.all([mailError(), getStore().mailOptOuts().catch(() => new Set<string>())]);
	return {
		check: {
			state: lastError ? 'error' : 'ok',
			details: [
				t.email.connected(account.email, dateOnly.format(new Date(account.connectedAt))),
				t.email.links(account.origin),
				...(optOut.size ? [t.email.optOuts(optOut.size)] : [])
			],
			problem: lastError ? (lastError === 'revoked' ? t.email.revoked : t.email.lastError(lastError)) : undefined
		},
		connected: true,
		canConnect
	};
}

/** Calls of the trigger that may be missed before it counts as stopped: an hour with a job every ten minutes. */
const STALE_AFTER = 6;

/** When the jobs last ran; a trigger that stopped firing shows as an error (#160). */
export async function jobsCheck(): Promise<Check> {
	const runs = await lastRuns();
	const names = JOB_NAMES.filter(isJobOn);
	const label = (name: JobName) => t.status.jobNames[name];
	const failed = names.filter((name) => runs[name] && !runs[name].ok);
	const lastAuto = Math.max(0, ...names.map((name) => (runs[name]?.auto ? runs[name].at : 0)));
	// The most frequent job says whether the trigger still fires; by the weekly backup it took three weeks to show.
	const shortest = Math.min(...names.map((name) => JOBS[name].everyMinutes));
	const stale = lastAuto > 0 && Date.now() - lastAuto > STALE_AFTER * shortest * 60 * 1000;
	return {
		state: failed.length || stale ? 'error' : lastAuto ? 'ok' : 'missing',
		details: names.map((name) => {
			const run = runs[name];
			return run ? `${t.status.jobRun(label(name), dateTime.format(new Date(run.at)), run.auto, run.ms)} · ${run.summary}` : t.status.jobNever(label(name));
		}),
		problem:
			[
				...failed.map((name) => t.status.jobFailed(label(name), runs[name]!.summary)),
				...(stale ? [t.status.jobsStale(dateTime.format(new Date(lastAuto)))] : []),
				...(lastAuto ? [] : [t.status.jobsNever])
			].join(' ') || undefined,
		hint: stale ? t.status.jobsStaleHint : lastAuto ? undefined : t.status.jobsNeverHint
	};
}

/** The copy outside Google and Cloudflare (#639): when the last one ended. Off is a choice, not a fault. */
export async function copyCheck(): Promise<Check> {
	const settings = copySettings();
	if (!settings.on) return settings.problem ? { state: 'error', details: [], problem: settings.problem, hint: t.outsideCopy.hint } : { state: 'ok', pill: t.outsideCopy.offPill, details: [t.outsideCopy.off] };
	const status = await copyStatus();
	const details = [
		status?.finishedAt ? t.outsideCopy.last(dateTime.format(new Date(status.finishedAt)), status.files) : t.outsideCopy.never,
		...(status?.underWay ? [t.outsideCopy.underWay] : [])
	];
	if (status?.overdue) return { state: 'error', details, problem: t.outsideCopy.overdue(REMIND_AFTER_DAYS), hint: t.outsideCopy.hint };
	return { state: 'ok', details };
}
