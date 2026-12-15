/**
 * Practice time that couldn't reach the server (#304): offline, a failed request or a busy
 * server. Kept on the device per part and sent later in one report each, so an evening of
 * practice on a bad connection still counts. Kept in localStorage: it's a few numbers, and the
 * report sent when the page closes can still write it.
 */
import { MAX_QUEUED_SECONDS } from '#lib/practice/practice.ts';
import { readLocalJson, writeLocal } from '#lib/local-storage.ts';
import { sendWithin } from './patience.ts';

/** Per account, so time kept on a shared device never counts for the next one who signs in there. */
const keyOf = (account: string) => `practice-pending:${account.toLowerCase()}`;

/** Seconds per part file, waiting to be sent. */
export type PracticeQueue = Record<string, number>;

/** The queue with `seconds` more for `file`; at most one opening's worth per part. */
export function addToQueue(queue: PracticeQueue, file: string, seconds: number): PracticeQueue {
	if (!(seconds > 0)) return queue;
	return { ...queue, [file]: Math.min(MAX_QUEUED_SECONDS, (queue[file] ?? 0) + Math.round(seconds)) };
}

/**
 * What a report's answer means for time waiting on the device: sent and counted, refused for good
 * (practice time off, not their part, signed out), or to try again later.
 */
export function outcome(status: number): 'sent' | 'refused' | 'retry' {
	if (status >= 200 && status < 300) return 'sent';
	if (status === 403 || status === 404 || status === 409) return 'refused';
	return 'retry';
}

function read(account: string): PracticeQueue {
	const parsed = readLocalJson(keyOf(account));
	if (!parsed || typeof parsed !== 'object') return {};
	return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0));
}

/** Without storage the time is lost, as before. */
function write(account: string, queue: PracticeQueue) {
	writeLocal(keyOf(account), Object.keys(queue).length ? JSON.stringify(queue) : null);
}

/** Keeps seconds for a part on the device until they can be sent. */
export function queuePractice(account: string, file: string, seconds: number) {
	write(account, addToQueue(read(account), file, seconds));
}

/**
 * The report on its way: taken out of the queue with an id before it's sent, and sent again with
 * the same id until the server answers. A report the server counted but whose answer got lost
 * (#303: a request given up after SEND_MS) is then only counted once.
 */
export type Report = { id: string; file: string; seconds: number };

const sendingKeyOf = (account: string) => `practice-sending:${account.toLowerCase()}`;

function readReport(account: string): Report | null {
	const parsed = readLocalJson(sendingKeyOf(account)) as Partial<Report> | undefined;
	if (!parsed || typeof parsed.id !== 'string' || typeof parsed.file !== 'string' || typeof parsed.seconds !== 'number' || !(parsed.seconds > 0)) return null;
	return { id: parsed.id, file: parsed.file, seconds: parsed.seconds };
}

function reportId(): string {
	return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The report to send next: the one already on its way, or the next part's time taken out of the
 * queue. Null when nothing waits, or when storage can't keep the report (then it isn't sent:
 * without a kept id a lost answer could count it twice).
 */
function nextReport(account: string): Report | null {
	const kept = readReport(account);
	if (kept) return kept;
	const queue = read(account);
	const [file, seconds] = Object.entries(queue)[0] ?? [];
	if (!file || !seconds) return null;
	const report = { id: reportId(), file, seconds };
	if (!writeLocal(sendingKeyOf(account), JSON.stringify(report))) return null;
	delete queue[file];
	write(account, queue);
	return report;
}

let sending: Promise<void> | null = null;

/** Sends what's waiting, one report per part; what can't go yet stays. */
export function sendQueuedPractice(account: string): Promise<void> {
	if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve();
	sending ??= (async () => {
		for (let report = nextReport(account); report; report = nextReport(account)) {
			let result: 'sent' | 'refused' | 'retry';
			try {
				const response = await sendWithin('/api/ueben', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ file: report.file, seconds: report.seconds, queued: true, report: report.id })
				});
				result = outcome(response.status);
			} catch {
				result = 'retry';
			}
			// Kept with its id for the next try.
			if (result === 'retry') break;
			// Sent or refused for good: it goes. Time added meanwhile is in the queue. Storage that
			// won't let it go would hand the same report back forever.
			if (!writeLocal(sendingKeyOf(account), null)) break;
		}
	})().finally(() => (sending = null));
	return sending;
}
