/** "Heute vor 20 Jahren" (#619): a past concert on today's date, for one line on the start page. */

/** Round anniversaries first: 25, 50, 75 …, then tens, then fives, then the rest. */
const roundness = (years: number) => (years % 25 === 0 ? 0 : years % 10 === 0 ? 1 : years % 5 === 0 ? 2 : 3);

/**
 * The concert to remember on `today` ("2026-12-24"), and how many years ago it was. Only concerts
 * whose full date is known count; of several, the roundest anniversary, then the oldest.
 */
export function onThisDay<T extends { id: string; dateKey: string }>(concerts: T[], today: string): { concert: T; years: number } | null {
	const thisYear = Number(today.slice(0, 4));
	const found = concerts
		.filter(({ dateKey }) => dateKey.length === 10 && dateKey.slice(4) === today.slice(4) && dateKey < today)
		.map((concert) => ({ concert, years: thisYear - Number(concert.dateKey.slice(0, 4)) }))
		.sort((a, b) => roundness(a.years) - roundness(b.years) || b.years - a.years || a.concert.id.localeCompare(b.concert.id));
	return found[0] ?? null;
}
