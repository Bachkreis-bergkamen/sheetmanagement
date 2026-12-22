import { features, isOn } from '#lib/server/env.ts';
import { isPastConcert, namedItem, reportPieces, type Library, type LibraryConcert } from '#lib/server/library.ts';
import { onlyGuests } from '#lib/repertoire/ensembles.ts';
import { reportScopeOf } from '#lib/server/report-scope.ts';
import { getFeedback, getLoans } from '#lib/server/repertoire.ts';
import { concertCheck } from '#lib/repertoire/concert-check.ts';
import { reportGaps } from '#lib/repertoire/music-report.ts';
import { loansOf } from '#lib/loans/loans.ts';
import type { RehearsalPlan } from '#lib/rehearsals/plan.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';

/** After the concert, the check stays this long: for the music list and returning rented music. */
const CHECK_AFTER_DAYS = 60;

/** The planners' "Konzert-Check" (#117–#119 together); null when it doesn't apply. */
export async function eventCheck(concert: LibraryConcert | undefined, event: ShownEvent | undefined, library: Library, plan: RehearsalPlan | null) {
	if (!concert?.sheet) return null;
	const past = isPastConcert(concert, library.today);
	if (past && (!event || event.daysUntil < -CHECK_AFTER_DAYS)) return null;
	const on = features();
	const loans = on.loans ? ((await getLoans())?.loans ?? []) : [];
	// What guests play isn't ours to rehearse or borrow.
	const names = concert.sheet.program.filter((entry) => !onlyGuests(entry.orchestra, concert.partners)).map((entry) => entry.pieceName);
	const rehearsalIds = event?.rehearsalIds ?? [];
	const planned = new Set(rehearsalIds.flatMap((id) => (plan?.byEvent.get(id) ?? []).map((entry) => normalize(entry.pieceName))));
	const gaps = new Set(reportGaps(reportPieces(library, concert, await reportScopeOf(concert))).map((gap) => gap.title));
	const id = encodeURIComponent(concert.id);
	const items = concertCheck({
		past,
		program: concert.program
			.filter((item) => !onlyGuests(item.orchestra, concert.partners))
			.map((item) => ({
				title: item.title,
				// A Besetzung voice without a part already counts as missing in the library (#249).
				status: item.status,
				duration: item.duration,
				inReport: !gaps.has(item.title)
			})),
		rehearsals: rehearsalIds.length,
		unplanned: [...new Set(names.map(normalize))].filter((name) => !planned.has(name)).length,
		loans: [...new Set(names)].flatMap((name) =>
			loansOf(loans, name).map((loan) => ({
				title: namedItem(library, loan.pieceName).title,
				dueBeforeConcert: !!loan.dueAt && loan.dueAt < concert.dateKey
			}))
		),
		urls: {
			program: `/kalender/${id}/programm`,
			plan: rehearsalIds.length ? `/kalender/${id}/probenplan` : undefined,
			report: on.musicReport ? `/kalender/${id}/drucken?art=musikfolge` : undefined,
			loans: '/leihmaterial',
			gaps: '/fehlende-stimmen'
		}
	});
	return items.length ? items : null;
}

/** Open piece wishes for this concert or for any time. */
export async function openWishes(concertTitle: string) {
	if (!isOn('wishes')) return 0;
	const wishes = (await getFeedback())?.wishes ?? [];
	return wishes.filter(
		(wish) => wish.kind === 'piece' && wish.status === 'open' && (!wish.concert || normalize(wish.concert) === normalize(concertTitle))
	).length;
}
