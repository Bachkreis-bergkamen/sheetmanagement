import * as t from '#lib/i18n/texts.ts';
import { getStore } from '../db/index.ts';
import { appEnv } from '../env.ts';
import { sendAudienceMails } from '../audience.ts';
import { copyOutside, copySettings } from '../outside-copy/index.ts';
import { checkConnections } from './check.ts';
import { backupData } from './backup.ts';
import { announceErrors } from './errors.ts';
import { checkParts } from './parts.ts';
import { rollCurrentProgram } from './program.ts';
import { applyRetention } from './retention.ts';
import { sendReminders } from './reminders.ts';
import { pruneTicketOrders } from './tickets.ts';
import { pruneTripLists } from './trips.ts';
import { warmCaches } from './warm.ts';
import { watchWebsite } from './website.ts';

/**
 * Work that runs on a schedule, not when someone opens a page (#160): one Cron Trigger
 * (cloudflare.config.ts) calls /api/jobs every few minutes, which runs the jobs that are due.
 * Each job is a plain function that /status can also start by hand. A job stays within
 * the free plan's CPU limit: it does a small step and leaves the rest for the next run.
 *
 * Cloudflare ends a Worker that goes over its limits without a word, in the middle of a job.
 * So each run is written down when it ends, together with the job that starts next: the jobs
 * before it stay done, and the next call of the trigger finds the one that never finished.
 */

export interface JobResult {
	ok: boolean;
	/** One line for /status. */
	summary: string;
}

interface Job {
	/** Runs when its last run is at least this old. */
	everyMinutes: number;
	run: () => Promise<JobResult>;
	/** Missing: always. While off it takes no place in a call of the trigger; by hand it says why it's off. */
	isOn?: () => boolean;
}

export const JOBS = {
	warm: { everyMinutes: 10, run: warmCaches },
	// Early in the list, so a full call never puts it off: an outage is told within 20 minutes.
	website: { everyMinutes: 10, run: watchWebsite },
	reminders: { everyMinutes: 30, run: () => sendReminders() },
	check: { everyMinutes: 24 * 60, run: checkConnections },
	parts: { everyMinutes: 10, run: () => checkParts() },
	retention: { everyMinutes: 24 * 60, run: applyRetention },
	errors: { everyMinutes: 60, run: announceErrors },
	backup: { everyMinutes: 7 * 24 * 60, run: backupData },
	tickets: { everyMinutes: 24 * 60, run: () => pruneTicketOrders() },
	trips: { everyMinutes: 24 * 60, run: () => pruneTripLists() },
	// The morning after a concert at the latest; in step, it reads no more than the cached archive.
	program: { everyMinutes: 6 * 60, run: () => rollCurrentProgram() },
	// Released mails about a concert, a few per run.
	audience: { everyMinutes: 10, run: sendAudienceMails },
	// Last, so it takes only the places the others leave: a round has days (#639).
	copy: { everyMinutes: 10, run: () => copyOutside(), isOn: () => copySettings().on }
} satisfies Record<string, Job>;

export type JobName = keyof typeof JOBS;
export const JOB_NAMES = Object.keys(JOBS) as JobName[];

export function isJobName(name: string): name is JobName {
	return (JOB_NAMES as string[]).includes(name);
}

export const isJobOn = (name: JobName): boolean => (JOBS[name] as Job).isOn?.() ?? true;

export interface JobRun extends JobResult {
	at: number;
	ms: number;
	/** By the Cron Trigger, or by hand on /status. */
	auto: boolean;
	/** The Worker was ended while it ran. */
	died?: boolean;
}

export type JobRuns = Partial<Record<JobName, JobRun>>;

/** A minute of slack: the trigger doesn't fire on the exact second. */
const SLACK_MS = 60 * 1000;

/** Jobs per call of the trigger; the others are due again on the next one, in a Worker with fresh limits. */
const PER_CALL = 4;
/** A job that died is tried again after this long at the latest, also a weekly one. */
const RETRY_MINUTES = 60;
/** A job noted as running for less than this may still be: the trigger comes back later. */
const RUNNING_MS = 15 * 60 * 1000;

/** The jobs to run now; those that died last time come last, so they can't hold up the others. */
export function dueJobs(runs: JobRuns, now: number): JobName[] {
	const due = JOB_NAMES.filter((name) => {
		if (!isJobOn(name)) return false;
		const last = runs[name];
		const every = last?.died ? Math.min(JOBS[name].everyMinutes, RETRY_MINUTES) : JOBS[name].everyMinutes;
		return !last || now - last.at >= every * 60 * 1000 - SLACK_MS;
	});
	return [...due.filter((name) => !runs[name]?.died), ...due.filter((name) => runs[name]?.died)];
}

// Kept in the database, shared by all Worker instances. Until 24 December 2026 they were in KV,
// which takes 1,000 writes a day and one a second per key (#348): too few for one after each job.
const KEY = 'jobs:runs:v2';
const KV_KEY = 'jobs:runs:v1';

interface JobLog {
	runs: JobRuns;
	/** The job the trigger's call is at. */
	running?: { name: JobName; at: number };
}

/** What this instance knows, for when the database doesn't answer. */
let memory: JobLog = { runs: {} };

async function readLog(): Promise<JobLog> {
	try {
		const stored = await getStore().getState(KEY);
		if (stored) return JSON.parse(stored) as JobLog;
		const before = (await appEnv().CACHE?.get(KV_KEY, 'json')) as JobRuns | null | undefined;
		return { runs: before ?? {} };
	} catch (cause) {
		console.error('Reading the last job runs failed:', cause);
		return memory;
	}
}

async function saveLog(log: JobLog) {
	memory = log;
	await getStore()
		.setState(KEY, JSON.stringify(log))
		.catch((cause: unknown) => console.error('Saving the job runs failed:', cause));
}

export const lastRuns = async (): Promise<JobRuns> => (await readLog()).runs;

async function run(name: JobName, auto: boolean): Promise<JobRun> {
	const started = Date.now();
	let result: JobResult;
	try {
		result = await JOBS[name].run();
	} catch (cause) {
		console.error(`Job ${name} failed:`, cause);
		result = { ok: false, summary: cause instanceof Error ? cause.message : String(cause) };
	}
	return { ok: result.ok, summary: result.summary, at: started, ms: Date.now() - started, auto };
}

/** One job, by hand on /status. */
export async function runJob(name: JobName, auto: boolean): Promise<JobRun> {
	const done = await run(name, auto);
	const log = await readLog();
	await saveLog({ ...log, runs: { ...log.runs, [name]: done } });
	return done;
}

/** What the Cron Trigger calls: the due jobs, one after another, a few per call. */
export async function runDueJobs(now = Date.now()): Promise<JobRuns> {
	const log = await readLog();
	const runs = { ...log.runs };
	if (log.running) {
		const { name, at } = log.running;
		if (now - at < RUNNING_MS) return {};
		runs[name] = { ok: false, summary: t.status.jobDied, at, ms: 0, auto: true, died: true };
	}
	const due = dueJobs(runs, now).slice(0, PER_CALL);
	const done: JobRuns = {};
	for (const name of due) {
		await saveLog({ runs: { ...runs, ...done }, running: { name, at: Date.now() } });
		done[name] = await run(name, true);
	}
	if (due.length || log.running) await saveLog({ runs: { ...runs, ...done } });
	return done;
}
