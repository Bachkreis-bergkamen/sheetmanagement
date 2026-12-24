import * as t from '#lib/i18n/texts.ts';
import { getStore } from '../db/index.ts';
import { KEEP_REQUESTS_HOURS } from '../requests.ts';
import { MAIL_PLACE, mailError } from '../mail/index.ts';
import { checkConnections } from './check.ts';
import { channels, channelsSetUp, deliver } from './deliver.ts';
import type { JobResult } from './index.ts';
import { maintainers } from '../maintainers.ts';

/** Kinds not seen for this long are forgotten. */
export const KEEP_ERRORS_DAYS = 30;

/**
 * New kinds of errors (#191), every hour: the maintainers (MAINTAINERS) get one notice about the kinds they
 * haven't heard of, so they know before members report it. A kind that comes back counts
 * up on /status without another notice. When Google ended the mail connection (#632), the
 * connection check says so right away, instead of a notice about each kind of failed mail.
 */
export async function announceErrors(): Promise<JobResult> {
	const store = getStore();
	await store.pruneErrors(KEEP_ERRORS_DAYS);
	// The saves-happen-once log (#191) has the same hourly rhythm; a day is all it needs.
	await store.pruneRequests(KEEP_REQUESTS_HOURS);
	const fresh = (await store.errorLog(KEEP_ERRORS_DAYS)).filter((group) => !group.notified);
	if (!fresh.length) return { ok: true, summary: t.reminders.errorsNone };

	const mailEnded = fresh.some((group) => group.place === MAIL_PLACE) && (await mailError()) === 'revoked';
	if (mailEnded) await checkConnections();
	const news = mailEnded ? fresh.filter((group) => group.place !== MAIL_PLACE) : fresh;

	let told = '';
	const ways = await channels();
	if (news.length && channelsSetUp(ways)) {
		const admins = maintainers();
		const first = news[0];
		const notice = { title: t.reminders.errorsTitle(news.length), body: t.reminders.errorsBody(first.place, first.message, news.length - 1), url: '/einstellungen/status#fehler', tag: 'error-log' };
		const reached = (await Promise.all(admins.map((admin) => deliver(admin, notice, ways)))).filter(Boolean);
		told = ` ${t.reminders.maintainersTold(reached.length)}`;
	}
	// Told or not: /status shows them either way, and a later notice about old kinds would only be noise.
	await store.markErrorsNotified(fresh.map((group) => group.fingerprint));
	return { ok: true, summary: t.reminders.errorsNew(fresh.length) + told };
}
