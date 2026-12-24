import { ANSWERS, type Answer } from './signups.ts';

/**
 * "Mehrere beantworten" (#569): every date ahead on one page, saved together. The form sends each
 * date's answer and the one the page was opened with, so only what the member changed is written
 * and an answer given on another device meanwhile isn't turned back.
 */

const isAnswer = (value: string): value is Answer => (ANSWERS as readonly string[]).includes(value);

export const answerField = (eventId: string) => `answer:${eventId}`;
export const wasField = (eventId: string) => `was:${eventId}`;

/** The changed answers of the dates in `ids`; anything else in the form is ignored. */
export function changedAnswers(data: FormData, ids: Iterable<string>): { id: string; answer: Answer }[] {
	const changed: { id: string; answer: Answer }[] = [];
	for (const id of ids) {
		const answer = String(data.get(answerField(id)) ?? '');
		if (isAnswer(answer) && answer !== String(data.get(wasField(id)) ?? '')) changed.push({ id, answer });
	}
	return changed;
}

/** A date on the page: its first and last day, "2027-03-01". */
export interface DaySpan {
	id: string;
	from: string;
	to: string;
}

/** The dates that touch the time away, both days included; the wrong way round counts too. */
export function datesWithin<D extends DaySpan>(dates: D[], from: string, to: string): D[] {
	if (!from || !to) return [];
	const [first, last] = from <= to ? [from, to] : [to, from];
	return dates.filter((date) => date.from <= last && date.to >= first);
}
