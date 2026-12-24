import { normalizeEmail, type User } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import type { Answer, Signups } from '#lib/signups/signups.ts';
import { isOn } from './env.ts';
import { feedbackUser } from './feedback.ts';
import { getSignups } from './repertoire.ts';
import { appendRecords, deleteRows, readTab, refreshAfterWrite, updateRecords, withSheetLock } from './sheet-writes.ts';

/**
 * Writes for sign-ups. One row per person and event: answering again changes that row,
 * found on a fresh read by event id and email. "Termin" and "Name" are only there to keep
 * the sheet readable; the app goes by the ids.
 */

const today = () => eventDay({ start: new Date().toISOString(), allDay: false }, config.timeZone);

export function saveSignup(
	event: { id: string; label: string },
	user: User,
	values: { answer: Answer; instrument?: string; comment?: string }
): Promise<void> {
	return saveSignups([{ event, ...values }], user);
}

/** One person's answers to several dates (#569), in one write; instrument and comment stay where they aren't given. */
export async function saveSignups(
	answers: { event: { id: string; label: string }; answer: Answer; instrument?: string; comment?: string }[],
	user: User
): Promise<void> {
	if (!answers.length) return;
	// Read and write in one turn: two answers in the same second each find the other's row.
	await withSheetLock(async () => {
		const table = await readTab('signups');
		const email = normalizeEmail(user.email);
		const added: Record<string, string>[] = [];
		const updates: { row: number; values: Record<string, string> }[] = [];
		const doubled: number[] = [];
		for (const { event, answer, instrument, comment } of answers) {
			const rows = table.rows.filter((row) => row.values.eventId === event.id && normalizeEmail(row.values.who) === email).map((row) => row.row);
			const values = {
				event: event.label,
				who: email,
				name: user.name,
				answer: t.signups.answerValues[answer],
				...(instrument !== undefined ? { instrument } : {}),
				...(comment !== undefined ? { comment } : {}),
				answeredAt: today(),
				eventId: event.id
			};
			if (rows.length) {
				updates.push({ row: rows[rows.length - 1], values });
				// Rows entered twice by hand: the newest wins, the rest go.
				doubled.push(...rows.slice(0, -1));
			} else added.push(values);
		}
		await updateRecords('signups', table, updates);
		await appendRecords('signups', table, added);
		await deleteRows('signups', table, doubled);
	});
	await refreshAfterWrite();
}

/** Takes the answer back: the person shows as "offen" again. */
export async function withdrawSignup(eventId: string, user: User): Promise<void> {
	await withSheetLock(async () => {
		const table = await readTab('signups');
		const email = normalizeEmail(user.email);
		await deleteRows(
			'signups',
			table,
			table.rows.filter((row) => row.values.eventId === eventId && normalizeEmail(row.values.who) === email).map((row) => row.row)
		);
	});
	await refreshAfterWrite();
}

/**
 * The viewer's own answers by event id, for the start page and the calendar list: which dates
 * still wait for an answer. Null when sign-ups are off, not set up, or nobody is signed in.
 */
export async function myAnswers(locals: App.Locals): Promise<Record<string, Answer> | null> {
	const user = feedbackUser(locals);
	if (!user || !isOn('signups')) return null;
	const list = await getSignups().catch((error) => {
		console.error('Loading the sign-ups failed:', error);
		return null;
	});
	if (!list) return null;
	const email = normalizeEmail(user.email);
	const mine: Record<string, Answer> = {};
	for (const [id, answers] of list.byEvent) {
		const found = answers.find((signup) => signup.email === email);
		if (found) mine[id] = found.answer;
	}
	return mine;
}

/** The sign-ups where they're on, for what people said they play at a date; null when off or unreadable. */
export async function signupsIfOn(): Promise<Signups | null> {
	if (!isOn('signups')) return null;
	return getSignups().catch((error) => {
		console.error('Loading the sign-ups failed:', error);
		return null;
	});
}
