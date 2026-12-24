import { normalizeEmail } from '#lib/access/access.ts';
import { signToken, verifyToken } from './session.ts';

/**
 * Links that answer without signing in: one sign-up from a reminder email (#123), or one date
 * poll from the link its planner sends. Signed with SESSION_SECRET and nothing stored. Each purpose is signed separately, so one kind of link is never taken for
 * another. (Links to set a password are in password.ts.)
 */

const ANSWER = 'signup-answer';
const POLL = 'poll-answer';

interface SignInData {
	e: string;
	/** Expiry, seconds since the epoch. */
	x: number;
}

interface AnswerData extends SignInData {
	/** The event's id. */
	ev: string;
}

const seconds = (ms: number) => Math.floor(ms / 1000);

/** Answering one event from a reminder; valid until `until` (the event's end, roughly). */
export const answerToken = (email: string, eventId: string, until: number, secret: string) =>
	signToken(ANSWER, { e: normalizeEmail(email), ev: eventId, x: seconds(until) } satisfies AnswerData, secret);

export async function readAnswerToken(token: string, secret: string, now = Date.now()): Promise<{ email: string; eventId: string } | null> {
	const data = await verifyToken<AnswerData>(ANSWER, token, secret);
	if (!data || typeof data.e !== 'string' || typeof data.ev !== 'string' || typeof data.x !== 'number' || data.x < seconds(now)) return null;
	return { email: normalizeEmail(data.e), eventId: data.ev };
}

interface PollData {
	e: string;
	/** The poll's id. */
	p: string;
}

/** One person's link to one date poll. No expiry of its own: the poll's deadline, closing or deleting it ends it. */
export const pollToken = (email: string, pollId: string, secret: string) =>
	signToken(POLL, { e: normalizeEmail(email), p: pollId } satisfies PollData, secret);

export async function readPollToken(token: string, secret: string): Promise<{ email: string; pollId: string } | null> {
	const data = await verifyToken<PollData>(POLL, token, secret);
	if (!data || typeof data.e !== 'string' || typeof data.p !== 'string') return null;
	return { email: normalizeEmail(data.e), pollId: data.p };
}
