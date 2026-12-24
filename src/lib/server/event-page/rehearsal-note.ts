import { fail } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { formText } from '#lib/server/feedback.ts';
import { today } from '#lib/server/members.ts';
import { getLibrary } from '#lib/server/library.ts';
import { getRehearsalNotes } from '#lib/server/repertoire.ts';
import { checkRehearsalNote, isEmptyNote, type RehearsalNote } from '#lib/notes/rehearsal-notes.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { notSaved } from '#lib/server/not-saved.ts';
import { appendRecords, deleteRows, ensureTab, readTab, refreshAfterWrite, SheetLayoutError, updateRecord, withSheetLock } from '#lib/server/sheet-writes.ts';
import { formatDay } from '#lib/events/format.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import * as t from '#lib/i18n/texts.ts';

const isRehearsal = (event: ShownEvent) => event.type === 'probe' || event.type === 'generalprobe';
/** A rehearsal can get its note once it has begun. */
const hasBegun = (event: ShownEvent) => event.past || event.daysUntil <= 0;

const shownNote = (note: RehearsalNote) => ({
	done: note.done,
	practise: note.practise,
	next: note.next,
	by: note.by,
	at: /^\d{4}-\d{2}-\d{2}$/.test(note.at) ? formatDay(note.at, config.locale) : note.at
});

/**
 * What a rehearsal did and what comes next (#145): its own note once it has begun; before
 * it, the note of the rehearsal before, so members know what to practise for it.
 */
export async function eventRehearsalNote(event: ShownEvent, events: ShownEvent[], locals: App.Locals) {
	if (!isRehearsal(event)) return null;
	const notes = (await getRehearsalNotes()).byEvent;
	const own = notes.get(event.id);
	const canWrite = locals.access.rights.has('programme.bearbeiten') && hasBegun(event);
	const rehearsals = events.filter(isRehearsal);
	const before = !own && !hasBegun(event) ? rehearsals[rehearsals.findIndex((e) => e.id === event.id) - 1] : undefined;
	const previous = before && notes.get(before.id);
	if (!own && !previous && !canWrite) return null;
	return {
		note: own ? shownNote(own) : null,
		canWrite,
		previous: before && previous ? { id: before.id, date: before.date.long, note: shownNote(previous) } : null
	};
}

/** Saves the rehearsal's note (#145); all fields empty removes it. One row per rehearsal. */
export async function saveRehearsalNote(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'programme.bearbeiten');
	const library = await getLibrary();
	const event = library.schedule.ok ? library.schedule.byId.get(id) : undefined;
	if (!event || !isRehearsal(event) || !hasBegun(event)) return fail(404, { rehearsalNoteError: t.rehearsalNotes.gone });
	const data = await request.formData();
	const input = { done: formText(data, 'done', 2000), practise: formText(data, 'practise', 2000), next: formText(data, 'next', 2000) };
	const values = checkRehearsalNote(input);
	if (!values) return fail(400, { rehearsalNoteError: t.rehearsalNotes.tooLong, rehearsalNoteValues: input });
	try {
		await ensureTab('rehearsalNotes');
		const signed = { ...values, by: locals.access.user?.name ?? '', at: today() };
		// Read and write in one turn (#156): two saves at once each find the other's row.
		await withSheetLock(async () => {
			const table = await readTab('rehearsalNotes');
			const rows = table.rows.filter((row) => row.values.eventId === event.id);
			if (isEmptyNote(values)) {
				await deleteRows('rehearsalNotes', table, rows.map((row) => row.row));
			} else if (rows.length) {
				// The last row is the one shown; extra rows entered by hand go.
				await updateRecord('rehearsalNotes', table, rows.at(-1)!.row, signed);
				await deleteRows('rehearsalNotes', table, rows.slice(0, -1).map((row) => row.row));
			} else {
				await appendRecords('rehearsalNotes', table, [{ rehearsal: `${event.displayTitle} · ${event.date.long}`, ...signed, eventId: event.id }]);
			}
		});
		await refreshAfterWrite();
	} catch (cause) {
		if (cause instanceof SheetLayoutError) return fail(409, { rehearsalNoteError: t.rehearsalNotes.notSetUp, rehearsalNoteValues: input });
		const { status, message } = notSaved('Saving a rehearsal note', cause, t.rehearsalNotes.failed);
		return fail(status, { rehearsalNoteError: message, rehearsalNoteValues: input });
	}
	return { rehearsalNoteSaved: true };
}
