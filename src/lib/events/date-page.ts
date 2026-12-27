import * as t from '#lib/i18n/texts.ts';
import type { IconName } from '#lib/components/Icon.svelte';

/** What a date's page (`/kalender/[id]`) works out before showing it, kept free of markup so it can be tested. */

export interface ToolLink {
	href: string;
	icon: IconName;
	text: string;
	/** A second, smaller line. */
	note?: string;
}

/** For the group chat: when, where and, for a concert, what's played. */
export function shareText({ title, when, location, program }: { title: string; when: string | undefined; location: string | undefined; program: { title: string }[] }): string {
	return [title, when, location, ...(program.length ? ['', `${t.concert.program}:`, ...program.map((item, i) => `${i + 1}. ${item.title}`)] : [])]
		.filter((line) => line !== undefined)
		.join('\n');
}

/** Before the concert, past rehearsals fold away so the next ones come first; afterwards all are simply listed. */
export function foldPast<T extends { past: boolean }>(rehearsals: T[]): { folded: T[]; shown: T[] } {
	const upcoming = rehearsals.filter((rehearsal) => !rehearsal.past);
	return upcoming.length ? { folded: rehearsals.filter((rehearsal) => rehearsal.past), shown: upcoming } : { folded: [], shown: rehearsals };
}

/** For those who run a concert's ticket sale and the door. */
export function ticketTools(tickets: { doorUrl?: string; manageUrl?: string } | null): ToolLink[] {
	const links: (ToolLink | false | undefined | '')[] = [
		tickets?.doorUrl && { href: tickets.doorUrl, icon: 'check', text: t.tickets.door, note: t.tickets.doorHint },
		tickets?.manageUrl && { href: tickets.manageUrl, icon: 'list', text: t.tickets.manage, note: t.tickets.manageHint }
	];
	return links.filter((link): link is ToolLink => !!link);
}
