import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { formatDay } from '#lib/events/format.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { audience as de } from '#lib/i18n/de/audience.ts';
import { audience as en } from '#lib/i18n/en/audience.ts';
import * as t from '#lib/i18n/texts.ts';
import { daysBefore } from '#lib/page-counts.ts';
import { buyer } from '#lib/tickets/tickets.ts';
import { readState, recordIn, sortedByKey, writeState } from './app-state.ts';
import { MemoryAudienceStore, SqlAudienceStore, type AudienceLang, type AudienceStore } from './audience-store.ts';
import { getStore } from './db/index.ts';
import type { D1 } from './db/sql.ts';
import { isDemo, orchestra } from './env.ts';
import type { JobResult } from './jobs/index.ts';
import { getLibrary, type Library } from './library.ts';
import { mailReady, sendMail } from './mail/index.ts';
import { today } from './members.ts';
import { perDatabase } from './polls-store.ts';
import { publicDetails, publicFeed, publishedIds, type PublicConcert } from './public-concerts.ts';
import { withSheetLock } from './sheet-lock.ts';
import { concertOnWebsite, openWebsite, websiteUrl } from './website-texts.ts';

/**
 * Emails about the next concert for the orchestra's audience (bachkreis-seite #54). People leave
 * their address on the website and confirm it with the link in a first mail. For each concert one
 * mail goes out, written from what the website shows, and only once an organiser releases it on
 * the concert's page. The jobs send it in small steps.
 */

const WORDS = { de, en } as const;
const LOCALES = { de: 'de-DE', en: 'en-GB' } as const;
/** The website's page for confirming and leaving; its query says which (?ja=, ?abmelden=). */
const PAGE = { de: '/konzert-mails', en: '/en/concert-emails' } as const;

/** From four weeks before; the to-do list asks two weeks before. */
export const RELEASE_DAYS = 28;
export const DUE_DAYS = 14;
/** An address nobody confirmed is deleted after this many days. */
const CONFIRM_DAYS = 7;

let demo: Promise<MemoryAudienceStore> | null = null;
const sql = perDatabase((db) => new SqlAudienceStore(db));

export async function audienceStore(): Promise<AudienceStore | null> {
	if (isDemo()) return (demo ??= demoAudience());
	const db = (env as { DB?: D1 }).DB;
	return db ? sql(db) : null;
}

export function resetDemoAudience() {
	demo = null;
}

async function demoAudience() {
	const store = new MemoryAudienceStore();
	for (const [i, name] of ['anna', 'bernd', 'clara'].entries()) {
		await store.ask(`${name}@example.org`, i ? 'de' : 'en', `demo-${name}`, '2026-12-01T10:00:00.000Z');
		await store.confirm(`demo-${name}`, '2026-12-01T10:05:00.000Z');
	}
	return store;
}

// ---------------------------------------------------------------- on the website

export type AudienceProblem = 'email' | 'rate' | 'gone' | 'unavailable';
export type AudienceResult = { ok: true } | { ok: false; status: number; problem: AudienceProblem };
const refused = (status: number, problem: AudienceProblem): AudienceResult => ({ ok: false, status, problem });

/** Sign-ups per visitor and per address, and all of them, per hour: each one sends a mail to an address someone typed. */
const PER_HOUR = { visitor: 5, address: 2, all: 40 };

const pageUrl = (site: string, lang: AudienceLang, query: string) => new URL(`${PAGE[lang]}?${query}`, site).href;

/**
 * Someone leaves their address. The answer is the same whether it is new or on the list already,
 * so nobody can find out who is.
 */
async function signUp(body: Record<string, unknown>, caller: string): Promise<AudienceResult> {
	const person = buyer('--', body.email);
	if (typeof person === 'string') return refused(400, 'email');
	const lang: AudienceLang = body.lang === 'en' ? 'en' : 'de';
	const [list, site, ready] = await Promise.all([audienceStore(), websiteUrl(), mailReady()]);
	if (!list || !site || !ready) return refused(503, 'unavailable');

	const store = getStore();
	const [byCaller, byAddress] = await Promise.all([store.hit(`audience:ip:${caller}`, 60), store.hit(`audience:mail:${person.email}`, 60)]);
	if (byCaller > PER_HOUR.visitor || byAddress > PER_HOUR.address || (await store.hit('audience:all', 60)) > PER_HOUR.all) return refused(429, 'rate');

	const token = await list.ask(person.email, lang, crypto.randomUUID() + crypto.randomUUID(), new Date().toISOString());
	if (!token) return { ok: true };
	const { mail } = WORDS[lang];
	const { name } = orchestra();
	const url = pageUrl(site, lang, `ja=${token}`);
	const sent = await sendMail(person.email, mail.confirmSubject(name), mail.confirmBody(name, url), { button: { label: mail.confirmButton, url, lead: mail.confirmLead } });
	return sent ? { ok: true } : refused(503, 'unavailable');
}

/** What the website passes on: an address (`email`, `lang`), or a link's token with `do`: "confirm" or "leave". */
export async function audienceRequest(body: Record<string, unknown>, caller: string): Promise<AudienceResult> {
	if (body.do === undefined) return signUp(body, caller);
	const token = typeof body.token === 'string' ? body.token.slice(0, 100) : '';
	const list = await audienceStore();
	if (!list) return refused(503, 'unavailable');
	if (body.do === 'confirm') return (await list.confirm(token, new Date().toISOString())) ? { ok: true } : refused(404, 'gone');
	if (body.do !== 'leave') return refused(404, 'gone');
	// Also fine when they had left already.
	await list.leave(token);
	return { ok: true };
}

/** Addresses nobody confirmed within a week; from the daily retention job. */
export async function pruneAudience(): Promise<void> {
	await (await audienceStore())?.prune(daysBefore(today(), CONFIRM_DAYS));
}

// ---------------------------------------------------------------- the mail about a concert

/** The mail as plain text. `url`: the concert's page; `leave`: the link to unsubscribe. */
export function concertMail(concert: PublicConcert, lang: AudienceLang, name: string, url: string, leave: string): { subject: string; text: string } {
	const { mail } = WORDS[lang];
	const other = lang === 'de' ? 'en' : 'de';
	const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALES[lang], options).format(new Date(date));
	const day = format(concert.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
	const time = concert.start && !concert.allDay ? mail.time(format(concert.start, { hour: '2-digit', minute: '2-digit', timeZone: config.timeZone })) : '';
	const programme = concert.program.map(({ composer, title }) => (composer ? `${composer}: ${title}` : title));
	const paragraphs = [
		mail.hello,
		mail.invite(name),
		[concert.title, [day, time].filter(Boolean).join(', '), concert.location, concert.partners.length ? `${mail.with} ${concert.partners.map((partner) => partner.name).join(', ')}` : ''].filter(Boolean).join('\n'),
		concert.text?.[lang] ?? concert.text?.[other],
		programme.length ? `${mail.programme}:\n${programme.join('\n')}` : '',
		concert.ticketNote?.[lang] || concert.ticketNote?.[other] ? `${mail.admission}: ${concert.ticketNote[lang] ?? concert.ticketNote[other]}` : '',
		`${mail.more}\n${url}`,
		mail.bye(name),
		`-- \n${mail.leave(leave)}`
	];
	return { subject: mail.subject(concert.title, day), text: paragraphs.filter(Boolean).join('\n\n') };
}

/** Which concerts had their mail: when it was released, to how many. */
const RELEASED_KEY = 'audience-released';
type Released = Record<string, { at: string; to: number }>;
const released = () => readState(RELEASED_KEY, (value): Released => recordIn(value));

async function publishedConcert(library: Library, id: string): Promise<PublicConcert | undefined> {
	const [published, details] = await Promise.all([publishedIds(), publicDetails()]);
	return published.has(id) ? publicFeed(library, published, details).upcoming.find((concert) => concert.id === id) : undefined;
}

type MailState = 'nobody' | 'closed' | 'no-mail' | 'early' | 'ready' | 'released';

/** The mail about a concert, for its page: whether it can go out, and how it reads. Null for one that isn't ahead and published. */
export async function audienceMail(event: ShownEvent, library: Library) {
	if (event.type !== 'konzert' || event.past || event.tentative) return null;
	const [concert, list] = await Promise.all([publishedConcert(library, event.id), audienceStore()]);
	if (!concert || !list) return null;
	const [subscribers, done, url, ready] = await Promise.all([list.count(), released(), concertOnWebsite(concert.slug), mailReady()]);
	const mine = done[event.id];
	const state: MailState = mine ? 'released' : !url ? 'closed' : !subscribers ? 'nobody' : !ready ? 'no-mail' : event.daysUntil > RELEASE_DAYS ? 'early' : 'ready';
	const base = (await websiteUrl()) ?? 'https://example.org';
	const text = (lang: AudienceLang) => concertMail(concert, lang, orchestra().name, url ?? base, pageUrl(base, lang, 'abmelden=…'));
	return {
		state,
		subscribers,
		from: formatDay(daysBefore(event.start.slice(0, 10), RELEASE_DAYS), config.locale),
		...(mine ? { released: { on: formatDay(mine.at.slice(0, 10), config.locale), to: mine.to, waiting: await list.waiting(event.id) } } : {}),
		preview: { de: text('de'), en: text('en') }
	};
}

/** Releases the mail about a concert, once. */
export async function releaseMail(event: ShownEvent, library: Library) {
	return withSheetLock(async () => {
		const mail = await audienceMail(event, library);
		const list = await audienceStore();
		if (mail?.state !== 'ready' || !list) return fail(409, { audienceError: t.audience.notNow });
		// Noted first: should the rest fail, nobody gets the mail twice.
		const note = async (to: number) => writeState(RELEASED_KEY, sortedByKey(Object.entries({ ...(await released()), [event.id]: { at: new Date().toISOString(), to } })));
		await note(mail.subscribers);
		const to = await list.release(event.id);
		if (to !== mail.subscribers) await note(to);
		return { audienceReleased: true };
	});
}

/** The published concerts within two weeks whose mail nobody released yet, for "Zu erledigen"; none while it can't go out. */
export async function mailsDue(concerts: { id: string; event?: Pick<ShownEvent, 'daysUntil'> }[]): Promise<Set<string>> {
	const near = concerts.filter(({ event }) => event && event.daysUntil <= DUE_DAYS);
	if (!near.length || !(await openWebsite()) || !(await mailReady()) || !(await (await audienceStore())?.count())) return new Set();
	const done = await released();
	return new Set(near.filter(({ id }) => !done[id]).map(({ id }) => id));
}

// ---------------------------------------------------------------- sending

/** Per run of the job, every ten minutes: each mail is a request, and a free Worker has 50 of them. */
const PER_RUN = 15;
/** Google lets a Gmail account send 500 mails a day; the app's sign-in links and reminders need their share. */
const PER_DAY = 300;
const MAX_TRIES = 3;

export async function sendAudienceMails(): Promise<JobResult> {
	const nothing = { ok: true, summary: t.audience.jobNothing };
	const list = await audienceStore();
	if (!list || !(await mailReady())) return nothing;
	const mails = await list.take(PER_RUN);
	if (!mails.length) return nothing;
	const [library, site] = await Promise.all([getLibrary(), websiteUrl()]);
	const counts = { sent: 0, failed: 0 };
	let full = false;
	for (const mail of mails) {
		full ||= (await getStore().hit('audience:sent', 24 * 60)) > PER_DAY;
		if (full) {
			await list.putBack(mail);
			continue;
		}
		const concert = await publishedConcert(library, mail.concertId);
		const url = await concertOnWebsite(concert?.slug);
		// Over, cancelled or taken off the website since: nobody needs the mail any more.
		if (!concert || !url || !site) continue;
		const leave = pageUrl(site, mail.lang, `abmelden=${mail.token}`);
		const { subject, text } = concertMail(concert, mail.lang, orchestra().name, url, leave);
		const words = WORDS[mail.lang].mail;
		if (await sendMail(mail.email, subject, text, { unsubscribe: leave, button: { label: words.button, url, lead: words.more } })) counts.sent++;
		else {
			counts.failed++;
			if (mail.tries + 1 < MAX_TRIES) await list.putBack({ ...mail, tries: mail.tries + 1 });
		}
	}
	return { ok: !counts.failed, summary: t.audience.job(counts.sent, counts.failed) };
}
