import { cleanText } from '#lib/album/album.ts';

/**
 * The audience's favourite piece (#668): after a concert, people in the hall choose one piece of
 * the evening on the website's programme and may leave a greeting. Votes are only counted; nothing
 * about who voted is kept. A greeting is read by the orchestra once an organiser has let it through.
 */

/** When the website asks, on the orchestra's own clock. */
export interface Voting {
	/** The concert's start, "2027-03-01T17:00". */
	from: string;
	/** The last day, "2027-03-02". */
	until: string;
}

export const GREETING_MAX = 300;
/** Greetings per concert: more than anyone reads, and an end for a program that sends them. */
export const GREETINGS_MAX = 300;

export interface Greeting {
	id: string;
	concertId: string;
	text: string;
	/** ISO time. */
	at: string;
	/** Let through by an organiser, so all members read it. */
	shown: boolean;
}

export interface Result {
	title: string;
	votes: number;
	/** Of the most chosen piece's votes, for the bar's length, 0 to 100. */
	percent: number;
}

/** What the clock on the wall says there, "2027-03-01T17:00": calendar times come with an offset, the demo's without. */
export function wallClock(time: string | Date, timeZone: string): string {
	if (typeof time === 'string' && !/(?:Z|[+-]\d{2}:?\d{2})$/.test(time)) return time.slice(0, 16);
	const parts = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(time));
	return parts.replace(' ', 'T');
}

function nextDay(day: string): string {
	const date = new Date(`${day}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + 1);
	return date.toISOString().slice(0, 10);
}

/** From the first note until the end of the next day; null for a date without a time, or with nothing to choose from. */
export function votingFor(event: { start: string; allDay: boolean } | undefined, titles: readonly string[], timeZone: string): Voting | null {
	if (!event || event.allDay || new Set(titles).size < 2) return null;
	const from = wallClock(event.start, timeZone);
	return { from, until: nextDay(from.slice(0, 10)) };
}

export const votingOpen = ({ from, until }: Voting, now: string) => now >= from && now.slice(0, 10) <= until;

/** The orchestra reads it from the day after: on the evening itself, few have voted. */
export const resultsOut = ({ from }: Voting, now: string) => now.slice(0, 10) > from.slice(0, 10);

/** The pieces of the evening, most votes first, then in the order they were played; votes for a piece no longer listed count no more. */
export function resultsOf(titles: readonly string[], votes: ReadonlyMap<string, number>): Result[] {
	const pieces = [...new Set(titles)].map((title) => ({ title, votes: votes.get(title) ?? 0 }));
	const most = Math.max(1, ...pieces.map((piece) => piece.votes));
	return pieces.sort((a, b) => b.votes - a.votes).map((piece) => ({ ...piece, percent: Math.round((piece.votes / most) * 100) }));
}

/** A greeting as kept; null for none, 'long' when it's too long. */
export function greetingText(value: unknown): string | null | 'long' {
	if (typeof value !== 'string' || !value.trim()) return null;
	return cleanText(value, GREETING_MAX) ?? 'long';
}
