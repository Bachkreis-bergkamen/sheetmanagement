/**
 * People who asked to play along through the orchestra's website (#621). The message itself goes by
 * email; the app keeps only who asked, with what they play, until they're invited.
 */
export interface Newcomer {
	email: string;
	name: string;
	/** In their words: "Fagott". */
	instrument: string;
	/** The orchestra they asked for, one of ours, or empty. */
	orchestra: string;
	/** ISO time. */
	askedAt: string;
	/** ISO time someone said they had answered; null while it waits. */
	answeredAt: string | null;
}

/** Without an invitation, a request is deleted after this many days. */
export const KEEP_DAYS = 60;
/** More than ask in two months: beyond it only the email tells of a request. */
export const MAX_KEPT = 200;

const MAX_LENGTH = 100;
const oneLine = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, MAX_LENGTH) : '');

/** What the website's form says about playing along; null for any other message. */
export function readPlaying(value: unknown, orchestras: readonly string[]): Pick<Newcomer, 'instrument' | 'orchestra'> | null {
	if (!value || typeof value !== 'object') return null;
	const { instrument, orchestra } = value as Record<string, unknown>;
	const plays = oneLine(instrument);
	return plays ? { instrument: plays, orchestra: orchestras.find((name) => name === orchestra) ?? '' } : null;
}

/** Those nobody answered yet first, the longest waiting on top. */
export const inOrder = (people: readonly Newcomer[]): Newcomer[] =>
	[...people].sort((a, b) => Number(!!a.answeredAt) - Number(!!b.answeredAt) || a.askedAt.localeCompare(b.askedAt));

/** The day a request goes. */
export function goesOn(askedAt: string): string {
	const day = new Date(askedAt);
	day.setUTCDate(day.getUTCDate() + KEEP_DAYS);
	return day.toISOString().slice(0, 10);
}

/** A mail for the person's own mail program: the app sends nothing to someone who only filled in a form. */
export const mailTo = (email: string, subject: string, body: string) => `mailto:${encodeURIComponent(email).replaceAll('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
