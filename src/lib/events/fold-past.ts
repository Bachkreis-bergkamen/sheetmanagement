/** Before the concert, past rehearsals fold away so the next ones come first; afterwards all are simply listed. */
export function foldPast<T extends { past: boolean }>(rehearsals: T[]): { folded: T[]; shown: T[] } {
	const upcoming = rehearsals.filter((rehearsal) => !rehearsal.past);
	return upcoming.length ? { folded: rehearsals.filter((rehearsal) => rehearsal.past), shown: upcoming } : { folded: [], shown: rehearsals };
}
