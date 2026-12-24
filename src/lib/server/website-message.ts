import * as t from '#lib/i18n/texts.ts';
import { buyer } from '#lib/tickets/tickets.ts';
import { getStore } from './db/index.ts';
import { appEnv } from './env.ts';
import { mailAccount, sendMail } from './mail/index.ts';

/**
 * Messages from the forms on the orchestra's website: mailed to the orchestra, never stored.
 * The caller can't choose the recipient, and the visitor gets no copy, so nobody can use the
 * form to send mail to strangers.
 */

/** Messages per caller and per sender. */
const PER_HOUR = 6;
/** All messages per hour: far above a real rush, far below what would fill the mailbox. */
const TOTAL_PER_HOUR = 60;
export const MAX_SUBJECT = 150;
export const MAX_TEXT = 5000;

/** Membership applications can go to the club behind the orchestra instead (MEMBERSHIP_EMAIL). */
export const TOPICS = ['kontakt', 'mitgliedschaft'] as const;
type Topic = (typeof TOPICS)[number];

export type MessageProblem = 'name' | 'email' | 'message' | 'rate' | 'unavailable';
export type MessageResult = { ok: true } | { ok: false; status: number; problem: MessageProblem };

const refused = (status: number, problem: MessageProblem): MessageResult => ({ ok: false, status, problem });

async function recipient(topic: Topic): Promise<string | undefined> {
	const env = appEnv();
	const contact = env.CONTACT_EMAIL?.trim() || env.LEGAL_EMAIL?.trim();
	const own = topic === 'mitgliedschaft' ? env.MEMBERSHIP_EMAIL?.trim() : undefined;
	return own || contact || (await mailAccount())?.email;
}

export async function sendWebsiteMessage(body: Record<string, unknown>, caller: string): Promise<MessageResult> {
	const person = buyer(body.name, body.email);
	if (typeof person === 'string') return refused(400, person === 'email' ? 'email' : 'name');
	const subject = typeof body.subject === 'string' ? body.subject.trim().replace(/\s+/g, ' ') : '';
	const text = typeof body.message === 'string' ? body.message.trim() : '';
	if (!subject || subject.length > MAX_SUBJECT || !text || text.length > MAX_TEXT) return refused(400, 'message');
	const topic = TOPICS.find((known) => known === body.topic) ?? 'kontakt';

	const store = getStore();
	const [byCaller, bySender] = await Promise.all([store.hit(`website:ip:${caller}`, 60), store.hit(`website:mail:${person.email}`, 60)]);
	if (byCaller > PER_HOUR || bySender > PER_HOUR) return refused(429, 'rate');
	// Counted only for messages that pass, so one blocked caller can't use up everyone's share.
	if ((await store.hit('website:all', 60)) > TOTAL_PER_HOUR) return refused(429, 'rate');

	const to = await recipient(topic);
	if (!to) return refused(503, 'unavailable');
	const sent = await sendMail(to, t.websiteMessage.subject(subject), t.websiteMessage.body(person.name, person.email, text), { replyTo: person.email });
	return sent ? { ok: true } : refused(503, 'unavailable');
}
