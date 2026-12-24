import { playsIn, type Member } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { eventDay, shortDateLabel } from '#lib/repertoire/dates.ts';
import { splitList } from '#lib/repertoire/lists.ts';
import { plannedInProgramOrder, programPositions } from '#lib/rehearsals/plan.ts';
import { namedItem, orchestraOf, type Library } from '#lib/server/library.ts';
import { programFor } from '#lib/server/my-concerts.ts';
import { getRehearsalPlan } from '#lib/server/repertoire.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * One rehearsal asked for in the URL (#115): the pieces planned for it, in the programme's
 * order, else the whole programme of the concert it prepares for, with a note saying so.
 */
export async function rehearsalOf(library: Library, id: string | null, member: Member | undefined) {
	const event = id && library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	if (!event || (event.type !== 'probe' && event.type !== 'generalprobe')) return null;
	const concert = event.concertId ? library.concertsById.get(event.concertId) : undefined;
	// A rehearsal of one orchestra ("Probe A") rehearses its programme and what it plays together with others.
	const own = concert && concert.orchestras.length > 1 ? orchestraOf(library, event) : undefined;
	const program = programFor(concert, member).filter((item) => !own || playsIn({ orchestras: splitList(own) }, item.orchestra));
	const planned = ((await getRehearsalPlan())?.byEvent.get(event.id) ?? []).map((entry) => namedItem(library, entry.pieceName, entry.notes));
	return {
		id: event.id,
		concertId: concert?.id,
		title: event.displayTitle,
		label: [event.date.long, event.date.time].filter(Boolean).join(' · '),
		jump: shortDateLabel(eventDay(event, config.timeZone), library.today, config.locale),
		// The date block in the switcher: a rehearsal tinted, a concert in the accent.
		day: event.date.day,
		month: event.date.month,
		days: event.daysUntil,
		concert,
		items: planned.length ? plannedInProgramOrder(program, planned) : program,
		// Numbered as in the concert, so "3" is the third piece the member plays there.
		position: programPositions(programFor(concert, member)),
		note: planned.length ? undefined : program.length ? t.myParts.wholeProgram : undefined
	};
}

/**
 * A rehearsal today or tomorrow, for a concert the member plays (#510): on a rehearsal evening
 * Meine Noten opens on tonight's pieces. The nearest one; none when no rehearsal is that close.
 */
export function soonRehearsal(library: Library, member: Member | undefined): string | null {
	if (!library.schedule.ok) return null;
	const soon = [...library.schedule.byId.values()]
		.filter((event) => (event.type === 'probe' || event.type === 'generalprobe') && !event.past && event.daysUntil <= 1 && !!event.concertId)
		.filter((event) => {
			const concert = library.concertsById.get(event.concertId!);
			return !!concert && (!member || playsIn(member, concert.orchestra));
		})
		.sort((a, b) => a.start.localeCompare(b.start));
	return soon[0]?.id ?? null;
}
