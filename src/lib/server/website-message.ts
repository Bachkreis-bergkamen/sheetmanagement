import * as t from '#lib/i18n/texts.ts';
import { buyer } from '#lib/tickets/tickets.ts';
import { getStore } from './db/index.ts';
import { appEnv } from './env.ts';
import { recordError } from './errors.ts';
import { readPlaying } from '#lib/newcomers/newcomers.ts';
import { config } from '#lib/config/index.ts';
import { newcomerStore } from './newcomers.ts';
import type { NewcomerStore } from './newcomers-store.ts';
import { mailAccount, sendMail } from './mail/index.ts';

/**
 * Messages from the forms on the orchestra's website: mailed to the orchestra, never stored. Of
 * someone who asks to play along, name, address and instrument are kept too (#621, newcomers.ts).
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

/** A locked PDF of a page or two is far smaller (base64 characters). */
const MAX_PDF = 200_000;
const PDF_NAME = 'beitrittserklaerung.pdf';

/**
 * The PDF of a membership application, which holds bank details: only one locked with a password
 * (the website locks it), so none ever lies readable in a mailbox. Null when it isn't.
 */
function lockedPdf(value: unknown): { name: string; type: string; base64: string } | null {
	if (typeof value !== 'string' || value.length > MAX_PDF || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
	try {
		const pdf = atob(value);
		return pdf.startsWith('%PDF-') && /\/Encrypt \d+ 0 R/.test(pdf) ? { name: PDF_NAME, type: 'application/pdf', base64: value } : null;
	} catch {
		return null;
	}
}

export type MessageProblem = 'name' | 'email' | 'message' | 'file' | 'rate' | 'unavailable';
export type MessageResult = { ok: true } | { ok: false; status: number; problem: MessageProblem };

const refused = (status: number, problem: MessageProblem): MessageResult => ({ ok: false, status, problem });

async function recipient(topic: Topic): Promise<string | undefined> {
	const env = appEnv();
	const contact = env.CONTACT_EMAIL?.trim() || env.LEGAL_EMAIL?.trim();
	const own = topic === 'mitgliedschaft' ? env.MEMBERSHIP_EMAIL?.trim() : undefined;
	return own || contact || (await mailAccount())?.email;
}

/** `fromWebsite`: the call came through the website's service binding; only then may it bring a file. */
export async function sendWebsiteMessage(body: Record<string, unknown>, caller: string, fromWebsite = false): Promise<MessageResult> {
	const person = buyer(body.name, body.email);
	if (typeof person === 'string') return refused(400, person === 'email' ? 'email' : 'name');
	const subject = typeof body.subject === 'string' ? body.subject.trim().replace(/\s+/g, ' ') : '';
	const text = typeof body.message === 'string' ? body.message.trim() : '';
	if (!subject || subject.length > MAX_SUBJECT || !text || text.length > MAX_TEXT) return refused(400, 'message');
	const topic = TOPICS.find((known) => known === body.topic) ?? 'kontakt';
	const attachment = body.pdf === undefined ? undefined : fromWebsite && topic === 'mitgliedschaft' ? lockedPdf(body.pdf) : null;
	if (attachment === null) return refused(400, 'file');

	const store = getStore();
	const [byCaller, bySender] = await Promise.all([store.hit(`website:ip:${caller}`, 60), store.hit(`website:mail:${person.email}`, 60)]);
	if (byCaller > PER_HOUR || bySender > PER_HOUR) return refused(429, 'rate');
	// Counted only for messages that pass, so one blocked caller can't use up everyone's share.
	if ((await store.hit('website:all', 60)) > TOTAL_PER_HOUR) return refused(429, 'rate');

	const playing = fromWebsite && topic === 'kontakt' ? readPlaying(body.playing, config.orchestras) : null;
	const kept = !!playing && (await keep({ ...person, ...playing, askedAt: new Date().toISOString() }));

	const to = await recipient(topic);
	const sent = !!to && (await sendMail(to, t.websiteMessage.subject(subject), t.websiteMessage.body(person.name, person.email, text), { replyTo: person.email, attachment }));
	if (sent) return { ok: true };
	// The visitor is told as well, but the maintainers should know that someone tried (#632): which form, not what was in it.
	await recordError({ source: 'server', place: 'Website', message: t.websiteMessage.lost(topic) });
	// Without the email it still waits under "Zu erledigen", so nobody has to send it twice.
	return kept ? { ok: true } : refused(503, 'unavailable');
}

/** Puts a request to play along on the list; the email goes out either way. */
async function keep(person: Parameters<NewcomerStore['add']>[0]): Promise<boolean> {
	try {
		const store = await newcomerStore();
		await store?.add({ email: person.email, name: person.name, instrument: person.instrument, orchestra: person.orchestra, askedAt: person.askedAt });
		return !!store;
	} catch (cause) {
		console.error('Keeping a request to play along failed:', cause);
		return false;
	}
}
