import { entryDay, planRetention, retentionCutoff } from '#lib/access/retention.ts';
import * as t from '#lib/i18n/texts.ts';
import { readSettings } from '#lib/settings.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { config } from '#lib/config/index.ts';
import { today } from '../members.ts';
import { getStore } from '../db/index.ts';
import { daysBefore } from '#lib/days.ts';
import { KEEP_DAYS } from '#lib/page-counts.ts';
import { getSchedule } from '../schedule.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecords } from '../sheet-writes.ts';
import { GRANT_IDLE_DAYS } from '../oauth/oauth.ts';
import { rehearsalAskStore } from '../rehearsal-asks.ts';
import { pruneAudience } from '../audience.ts';
import { pruneBuddies } from '../buddies.ts';
import { pruneGreetings } from '../favourites.ts';
import { pruneOffers } from '../offers.ts';
import { pruneNewcomers } from '../newcomers.ts';
import { pruneSectionals } from '../polls.ts';
import { pruneStandIns } from '../stand-ins.ts';
import type { JobResult } from './index.ts';

/** What goes by itself once it's old, whatever the setting: each on its own, so one that fails doesn't keep the others. */
const cleanUps = (): [what: string, prune: () => Promise<unknown>][] => [
	// The page counts (#185) hold nothing personal, but needn't grow forever either.
	['Pruning the page counts', async () => getStore().prunePageCounts(daysBefore(today(), KEEP_DAYS))],
	['Pruning the speed counts', async () => getStore().pruneVitals(daysBefore(today(), KEEP_DAYS))],
	// Old rate-limit windows are of no use any more; a day covers every limit the app has (#350).
	['Pruning the rate limits', async () => getStore().pruneHits(24)],
	// Apps connected over MCP and not used for long: the member would connect again anyway.
	['Pruning the connected apps', async () => getStore().pruneGrants(GRANT_IDLE_DAYS)],
	// "Bitte proben" (#615) for concerts long over.
	['Pruning the rehearsal asks', async () => (await rehearsalAskStore())?.prune(daysBefore(today(), 365))],
	// Requests to play along from the website (#621), two months after they came.
	['Pruning the requests to play along', pruneNewcomers],
	// Addresses for concert emails that nobody confirmed.
	['Pruning the unconfirmed addresses', pruneAudience],
	// What became of parts members uploaded, once it's old news.
	['Pruning the uploaded parts', pruneOffers],
	// Buddies (#667), once the new member has settled in.
	['Pruning the buddies', pruneBuddies],
	// Greetings from the audience (#668) nobody let through.
	['Pruning the greetings', pruneGreetings],
	// Who helped out at a concert with a link of their own (#620), the day after it.
	['Taking stand-ins off past plans', pruneStandIns],
	// Sectionals members arranged themselves (#622), a month after their last date.
	['Pruning the sectionals', pruneSectionals]
];

/**
 * Retention (#158), once a day: sign-ups and attendance from before the seasons set on
 * /einstellungen lose the person's name (see #lib/access/retention.ts). Off unless set.
 */
export async function applyRetention(): Promise<JobResult> {
	for (const [what, prune] of cleanUps()) await prune().catch((error) => console.error(`${what} failed:`, error));
	const settings = await readTab('settings').catch((cause) => (cause instanceof SheetLayoutError ? undefined : Promise.reject(cause)));
	const seasons = settings ? readSettings(settings.rows).retention : undefined;
	if (!seasons) return { ok: true, summary: t.status.retentionOff };

	const cutoff = retentionCutoff(today(), seasons);
	const schedule = await getSchedule();
	const days = new Map(schedule.ok ? schedule.events.map((event) => [event.id, eventDay(event, config.timeZone)]) : []);
	const newId = () => crypto.randomUUID().slice(0, 8);
	const anonymous = t.retention.anonymous;

	let changed = 0;
	for (const key of ['signups', 'attendance'] as const) {
		const table = await readTab(key).catch((cause) => (cause instanceof SheetLayoutError ? undefined : Promise.reject(cause)));
		if (!table) continue;
		const plan = planRetention(
			table.rows,
			(values: Record<string, string>) => entryDay(days.get(values.eventId), values.answeredAt, values.event),
			cutoff,
			{ anonymous, newId, clear: key === 'signups' ? ['comment'] : [] }
		);
		await updateRecords(key, table as never, plan as never);
		changed += plan.length;
	}
	if (changed) await refreshAfterWrite();
	return { ok: true, summary: t.status.retentionDone(changed, cutoff) };
}
