import { normalizeEmail } from '#lib/access/access.ts';
import { isScanWish, reportSubject, submitterEmail, type ReportKind } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { peopleWithRight } from '#lib/reminders/reminders.ts';
import { authConfig } from './auth/index.ts';
import { runInBackground } from './env.ts';
import { notify, pushReady } from './push/index.ts';
import { getAccessList } from './repertoire.ts';

/**
 * Notifications about problem reports, on the devices people allowed them on: whoever looks
 * after the music hears of a new report, and the member who reported it hears when it's done.
 * Sent after the response, so saving never waits for a push service; failing only logs.
 */

/** Who looks after reports, as on /meldungen. */
export const REPORT_RIGHT = 'stuecke.bearbeiten';

function send(what: string, work: () => Promise<unknown>) {
	if (!pushReady()) return;
	runInBackground(work().catch((error) => console.error(`${what} failed:`, error)));
}

/**
 * "Neue Meldung – Avengers: Trompete 1 – Seiten fehlen" to the organisers, not the one who reported it;
 * a scan wish, already on the scanning team's list, says so and leads there.
 */
export function announceReport(report: { id: string; pieceName: string; part: string; kind: ReportKind }, by: string, { wish = false } = {}) {
	send('Announcing a new report', async () => {
		const auth = authConfig();
		const me = normalizeEmail(by);
		const people = peopleWithRight(await getAccessList(), auth.mode === 'on' ? auth.bootstrapAdmins : [], REPORT_RIGHT).filter((email) => email !== me);
		await notify(people, {
			title: wish ? t.reports.push.wishTitle : t.reports.push.newTitle,
			body: t.reports.push.body(report.pieceName, reportSubject(report)).slice(0, 200),
			url: wish ? '/meldungen?ansicht=scannen' : '/meldungen',
			tag: wish ? 'scan-wish-new' : 'report-new'
		});
	});
}

/** "Deine Meldung ist erledigt – Avengers: Trompete 1 – Seiten fehlen" to the member who reported it. */
export function announceDone(report: { id: string; pieceId: string; pieceName: string; part: string; kind: ReportKind; reportedBy: string }, by: string) {
	const reporter = submitterEmail(report.reportedBy);
	if (!reporter || reporter === normalizeEmail(by)) return;
	send('Announcing a done report', () =>
		notify([reporter], {
			title: isScanWish(report) ? t.reports.push.wishDoneTitle : t.reports.push.doneTitle,
			body: t.reports.push.body(report.pieceName, reportSubject(report)).slice(0, 200),
			// A wished piece's folder is new, so the report doesn't know it.
			url: report.pieceId ? `/stuecke/${encodeURIComponent(report.pieceId)}` : `/stuecke?suche=${encodeURIComponent(report.pieceName.split(' – ')[0])}`,
			tag: `report-${report.id}`
		})
	);
}
