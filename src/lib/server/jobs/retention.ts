import { entryDay, planRetention, retentionCutoff } from '#lib/access/retention.ts';
import * as t from '#lib/i18n/texts.ts';
import { readSettings } from '#lib/settings.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { config } from '#lib/config/index.ts';
import { today } from '../members.ts';
import { getStore } from '../db/index.ts';
import { daysBefore, KEEP_DAYS } from '#lib/page-counts.ts';
import { getSchedule } from '../schedule.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecords } from '../sheet-writes.ts';
import { GRANT_IDLE_DAYS } from '../oauth/oauth.ts';
import { rehearsalAskStore } from '../rehearsal-asks.ts';
import { pruneAudience } from '../audience.ts';
import { pruneBuddies } from '../buddies.ts';
import { pruneGreetings } from '../favourites.ts';
import { pruneNewcomers } from '../newcomers.ts';
import { pruneSectionals } from '../polls.ts';
import { pruneStandIns } from '../stand-ins.ts';
import type { JobResult } from './index.ts';

/**
 * Retention (#158), once a day: sign-ups and attendance from before the seasons set on
 * /einstellungen lose the person's name (see #lib/access/retention.ts). Off unless set.
 */
export async function applyRetention(): Promise<JobResult> {
	// The page counts (#185) hold nothing personal, but needn't grow forever either.
	await getStore()
		.prunePageCounts(daysBefore(today(), KEEP_DAYS))
		.catch((error) => console.error('Pruning the page counts failed:', error));
	await getStore()
		.pruneVitals(daysBefore(today(), KEEP_DAYS))
		.catch((error) => console.error('Pruning the speed counts failed:', error));
	// Old rate-limit windows are of no use any more; a day covers every limit the app has (#350).
	await getStore()
		.pruneHits(24)
		.catch((error) => console.error('Pruning the rate limits failed:', error));
	// Apps connected over MCP and not used for long: the member would connect again anyway.
	await getStore()
		.pruneGrants(GRANT_IDLE_DAYS)
		.catch((error) => console.error('Pruning the connected apps failed:', error));
	// "Bitte proben" (#615) for concerts long over.
	await rehearsalAskStore()
		.then((store) => store?.prune(daysBefore(today(), 365)))
		.catch((error) => console.error('Pruning the rehearsal asks failed:', error));
	// Requests to play along from the website (#621), two months after they came.
	await pruneNewcomers().catch((error) => console.error('Pruning the requests to play along failed:', error));
	// Addresses for concert emails that nobody confirmed.
	await pruneAudience().catch((error) => console.error('Pruning the unconfirmed addresses failed:', error));
	// Buddies (#667), once the new member has settled in.
	await pruneBuddies().catch((error) => console.error('Pruning the buddies failed:', error));
	// Greetings from the audience (#668) nobody let through.
	await pruneGreetings().catch((error) => console.error('Pruning the greetings failed:', error));
	// Who helped out at a concert with a link of their own (#620), the day after it.
	await pruneStandIns().catch((error) => console.error('Taking stand-ins off past plans failed:', error));
	// Sectionals members arranged themselves (#622), a month after their last date.
	await pruneSectionals().catch((error) => console.error('Pruning the sectionals failed:', error));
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
