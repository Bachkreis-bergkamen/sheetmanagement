import { config } from '#lib/config/index.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';
import { concertOrchestras, sameOrchestra } from '#lib/repertoire/orchestras.ts';
import { readState, stringsIn, writeState } from './app-state.ts';
import { orchestraOf, type Library, type ProgramItem } from './library.ts';

/**
 * Open rehearsals: a planner opens one on its page, and the orchestra's website invites people to
 * come and try it. Only for the orchestras of grown-ups (`adultOrchestras`): where and when young
 * players meet is never public, so a rehearsal they join drops out again by itself.
 */

/** Bumped when a field changes meaning or goes away; new fields don't bump it. */
export const OPEN_REHEARSALS_VERSION = 1;

export interface OpenRehearsal {
	id: string;
	start: string;
	end: string;
	location?: string;
	/** Short names. */
	orchestras: string[];
	/** From the rehearsal plan; empty while nothing is planned. */
	pieces: { title: string; composer?: string }[];
}

const KEY = 'open-rehearsals';

const storedIds = () => readState(KEY, (value) => new Set(stringsIn(value)));

/** A rehearsal still to come, with a time, of grown-ups only. */
export function canBeOpen(event: ShownEvent, orchestra: string | undefined, adults = config.adultOrchestras ?? []): boolean {
	const playing = concertOrchestras(orchestra);
	return (
		event.type === 'probe' &&
		!event.past &&
		!event.tentative &&
		!event.allDay &&
		playing.length > 0 &&
		playing.every((name) => adults.some((adult) => sameOrchestra(adult, name)))
	);
}

/** For the rehearsal's page: whether it is open; null when it can't be. */
export async function openState(event: ShownEvent, orchestra: string | undefined): Promise<{ open: boolean } | null> {
	return canBeOpen(event, orchestra) ? { open: (await storedIds()).has(event.id) } : null;
}

/** Opens or closes one; `upcoming` are the ids worth keeping, so past rehearsals don't pile up. */
export async function setOpen(id: string, open: boolean, upcoming: Set<string>): Promise<void> {
	const ids = new Set([...(await storedIds())].filter((known) => upcoming.has(known)));
	if (open) ids.add(id);
	else ids.delete(id);
	await writeState(KEY, [...ids].sort());
}

/** What the website shows, soonest first. Checked again here: a date may have changed since it was opened. */
export async function openRehearsals(library: Library, planned: (id: string) => Pick<ProgramItem, 'title' | 'pieceId'>[]): Promise<OpenRehearsal[]> {
	const { schedule } = library;
	if (!schedule.ok) return [];
	const open = await storedIds();
	return schedule.events
		.filter((event) => open.has(event.id) && canBeOpen(event, orchestraOf(library, event)))
		.sort((a, b) => a.start.localeCompare(b.start))
		.map((event) => ({
			id: event.id,
			start: event.start,
			end: event.end,
			...(event.location ? { location: event.location } : {}),
			orchestras: concertOrchestras(orchestraOf(library, event)),
			pieces: planned(event.id).map(({ title, pieceId }) => {
				const composer = pieceId ? library.piecesById.get(pieceId)?.composer : undefined;
				return { title, ...(composer ? { composer } : {}) };
			})
		}));
}
