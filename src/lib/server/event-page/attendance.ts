import { countingMembers, isAdminOnly, normalizeEmail } from '#lib/access/access.ts';
import { config } from '#lib/config/index.ts';
import { feedbackUser } from '#lib/server/feedback.ts';
import { isOn } from '#lib/server/env.ts';
import type { Library } from '#lib/server/library.ts';
import { getAccessList, getAttendance } from '#lib/server/repertoire.ts';
import { attendanceSummary } from '#lib/attendance/attendance.ts';
import type { RehearsalPlan } from '#lib/rehearsals/plan.ts';
import { normalize } from '#lib/repertoire/sheet.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';

/**
 * Attendance (#120). A rehearsal that has begun: how many came, for those who take it.
 * A concert: per member, how many of its rehearsals they came to, overall and per piece,
 * for those who take attendance; members see only their own count.
 */
export async function eventAttendance(event: ShownEvent, library: Library, plan: RehearsalPlan | null, locals: App.Locals) {
	if (!isOn('attendance')) return null;
	const canTake = locals.access.rights.has('anwesenheit.erfassen');
	const user = feedbackUser(locals);
	const isRehearsal = event.type === 'probe' || event.type === 'generalprobe';
	if (isRehearsal) {
		if (!canTake || event.daysUntil > 0) return null;
		const taken = await getAttendance();
		if (!taken) return { kind: 'rehearsal' as const, state: 'not-set-up' as const };
		const entries = [...(taken.byEvent.get(event.id)?.values() ?? [])];
		return {
			kind: 'rehearsal' as const,
			state: 'ready' as const,
			present: entries.filter((entry) => entry.present).length,
			of: entries.length,
			url: `/kalender/${encodeURIComponent(event.id)}/anwesenheit`
		};
	}
	if (event.type !== 'konzert' || !user) return null;
	const [taken, access] = await Promise.all([getAttendance(), canTake ? getAccessList() : null]);
	if (!taken) return null;
	const email = normalizeEmail(user.email);
	const planned = (id: string) => (plan?.byEvent.get(id) ?? []).map((entry) => normalize(entry.pieceName));
	const concert = library.concertsById.get(event.id);
	const orchestra = concert?.orchestra;
	// Ticked present at least once; unticked rows of the conductor or the board don't count.
	const recorded = new Set(
		event.rehearsalIds.flatMap((id) => [...(taken.byEvent.get(id)?.values() ?? [])].filter((entry) => entry.present).map((entry) => entry.email))
	);
	// Players: active members with an instrument; anyone else once they were ticked present.
	const people = canTake
		? [
				...new Set([
					...countingMembers(access?.members ?? [], orchestra, library.today)
						.filter((member) => member.instrument)
						.map((member) => member.email),
					...[...recorded].filter((email) => !isAdminOnly(access?.membersByEmail.get(email)))
				])
			]
		: [email];
	const summary = attendanceSummary(taken, event.rehearsalIds, people, planned);
	if (!summary.taken) return null;
	// Own count for anyone with a row: a player who missed every rehearsal sees that too.
	const hasRow = event.rehearsalIds.some((id) => taken.byEvent.get(id)?.has(email));
	const mine = hasRow ? summary.members.find((member) => member.email === email) : undefined;
	if (!canTake) return { kind: 'concert' as const, taken: summary.taken, mine: mine && { present: mine.present, of: mine.of }, table: null };
	// Columns: the programme's pieces that were planned at a rehearsal with attendance taken.
	const program = concert?.sheet?.program ?? [];
	const columns = program
		.map((entry, i) => ({ key: normalize(entry.pieceName), title: concert?.program[i]?.title ?? entry.pieceName }))
		.filter((column) => summary.members.some((member) => member.pieces.get(column.key)?.of));
	const names = new Map([...(access?.members ?? [])].map((member) => [member.email, member.name]));
	for (const id of event.rehearsalIds) for (const entry of taken.byEvent.get(id)?.values() ?? []) if (!names.has(entry.email)) names.set(entry.email, entry.name);
	const rows = summary.members
		.map((member) => ({
			name: names.get(member.email) ?? member.email,
			present: member.present,
			of: member.of,
			pieces: columns.map((column) => member.pieces.get(column.key) ?? null)
		}))
		// Who missed most first: that's what the conductor looks for before the concert.
		.sort((a, b) => a.present / (a.of || 1) - b.present / (b.of || 1) || a.name.localeCompare(b.name, config.locale));
	return {
		kind: 'concert' as const,
		taken: summary.taken,
		mine: mine && { present: mine.present, of: mine.of },
		table: { columns: columns.map((column) => column.title), rows }
	};
}
