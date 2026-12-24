import { fail } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { requireRight } from '#lib/server/auth/index.ts';
import { getLibrary, orchestraOf } from '#lib/server/library.ts';
import { canBeOpen, openState, setOpen } from '#lib/server/open-rehearsals.ts';

/** Whether the website invites to this rehearsal, for those who plan dates; null when it can't. */
export const eventOpenRehearsal = async (event: ShownEvent, orchestra: string | undefined, locals: App.Locals) =>
	locals.access.rights.has('termine.planen') ? openState(event, orchestra) : null;

/** Opens a rehearsal to anyone who wants to try it, or closes it again. */
export async function saveOpenRehearsal(id: string, request: Request, locals: App.Locals) {
	requireRight(locals, 'termine.planen');
	const open = (await request.formData()).get('open') === 'on';
	const library = await getLibrary();
	const { schedule } = library;
	const event = schedule.ok ? schedule.byId.get(id) : undefined;
	if (!schedule.ok || !event || (open && !canBeOpen(event, orchestraOf(library, event)))) return fail(400, { openRehearsalError: t.concert.openRehearsal.impossible });
	await setOpen(id, open, new Set(schedule.events.filter((other) => !other.past).map((other) => other.id)));
	return { openRehearsalSaved: open };
}
