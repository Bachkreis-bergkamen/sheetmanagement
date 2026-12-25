/**
 * Who a date poll (#95) is for: the groups an organiser chose, or one section of one orchestra
 * for a sectional rehearsal its members arrange themselves (#622). Whoever may see a poll isn't
 * always asked by it.
 */

import { currentStatus, isAdminOnly, playsIn, type Member } from '#lib/access/access.ts';
import type { OrchestraConfig } from '#lib/config/types.ts';
import { formatInstrument, parseInstrument, parseInstruments } from '#lib/music/my-parts.ts';
import type { Poll, Sectional } from './polls.ts';

/** What decides whether someone is asked. */
export type Asked = Pick<Member, 'groups' | 'orchestras' | 'status' | 'pausedUntil' | 'instrument'>;

/** Whether one of the poll's groups is among these. */
export function asksGroups(poll: Pick<Poll, 'groups'>, groups: string[]): boolean {
	const mine = new Set(groups.map((group) => group.trim().toLowerCase()));
	return poll.groups.some((group) => mine.has(group.trim().toLowerCase()));
}

/**
 * Whether a poll waits for someone's answer: one of its groups is theirs, or for a sectional
 * they play in that section now. Planning dates or having made the poll isn't enough.
 */
export function asks(poll: Pick<Poll, 'groups' | 'sectional'>, member: Asked | undefined, today: string, config: OrchestraConfig): boolean {
	if (!member) return false;
	if (!poll.sectional) return asksGroups(poll, member.groups);
	return currentStatus(member, today) === 'aktiv' && playsIn(member, poll.sectional.orchestra) && inSection(member, poll.sectional.section, config);
}

/** Who may see a poll: whoever it asks, whoever made it, and those who plan dates. */
export const canSeePoll = (poll: Pick<Poll, 'createdBy'>, viewer: { email: string; plans: boolean }, asked: boolean): boolean =>
	viewer.plans || asked || poll.createdBy === viewer.email;

/** Whether someone plays in a section. "Geige" is every violin; "Geige II" also has those who gave no number. */
export function inSection(member: Pick<Member, 'instrument'>, section: string, config: OrchestraConfig): boolean {
	const wanted = parseInstrument(section, config);
	if (!wanted) return false;
	return parseInstruments(member.instrument ?? '', config).some(
		({ instrument, numbers }) => instrument === wanted.instrument && (!wanted.numbers.length || !numbers.length || numbers.some((number) => wanted.numbers.includes(number)))
	);
}

/** The sections a member can call together: for "Geige II" the second violins, or all the violins. */
export function ownSections(member: Pick<Member, 'instrument'>, config: OrchestraConfig): string[] {
	const sections = parseInstruments(member.instrument ?? '', config).flatMap(({ instrument, numbers }) => [
		...numbers.map((number) => formatInstrument({ instrument, numbers: [number] })),
		formatInstrument({ instrument, numbers: [] })
	]);
	return [...new Set(sections)];
}

/** Whether someone may propose a sectional: whoever plays now. Accounts that only administer, and people on a break, don't. */
export const mayPropose = (member: Pick<Member, 'status' | 'pausedUntil'> | undefined, today: string): boolean =>
	!!member && !isAdminOnly(member) && currentStatus(member, today) === 'aktiv';

/** So many of a member's own proposals may wait for answers at once: enough to plan, too few to pester. */
export const OPEN_PROPOSALS = 2;

/** The sectional a form asks for ("section", "orchestra", "place"), limited to what the member plays; null for anything else. */
export function sectionalFromForm(data: FormData, sections: string[], orchestras: string[]): Sectional | null {
	const text = (name: string) => String(data.get(name) ?? '').trim();
	const section = text('section') || (sections.length === 1 ? sections[0] : '');
	const orchestra = text('orchestra') || (orchestras.length === 1 ? orchestras[0] : '');
	if (!sections.includes(section) || (orchestras.length > 0 && !orchestras.includes(orchestra))) return null;
	return { section, orchestra, place: text('place').slice(0, 120) || undefined };
}
