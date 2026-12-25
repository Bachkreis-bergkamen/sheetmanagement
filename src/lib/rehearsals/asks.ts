/**
 * "Bitte proben" (#615): a member asks for a piece to be rehearsed, with the passage if they like.
 * Whoever plans the rehearsals sees how many asked, never who.
 */

export interface RehearsalAsk {
	email: string;
	concertId: string;
	pieceId: string;
	/** "ab Takt 40", in the member's words; empty for the whole piece. */
	passage: string;
	/** ISO time; asking again or changing the passage starts anew. */
	askedAt: string;
}

export const PASSAGE_LENGTH = 60;

/** From this many on a section is named; below it, the number alone could give someone away. */
export const SECTION_FROM = 3;

export const passageOf = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, PASSAGE_LENGTH).trim();

/** A past rehearsal: when it began, and the ids of the pieces planned for it. */
export interface HeldRehearsal {
	start: string;
	pieceIds: ReadonlySet<string>;
}

/** The asks still standing: a piece rehearsed since then was heard. */
export function standing<T extends Pick<RehearsalAsk, 'pieceId' | 'askedAt'>>(asks: readonly T[], held: readonly HeldRehearsal[]): T[] {
	return asks.filter((ask) => {
		const asked = Date.parse(ask.askedAt);
		return !held.some((rehearsal) => rehearsal.pieceIds.has(ask.pieceId) && Date.parse(rehearsal.start) > asked);
	});
}

export interface AskSummary {
	total: number;
	/** Only sections with SECTION_FROM asks or more, the most first; the rest are in `total` alone. */
	sections: { instrument: string; count: number; passages: string[] }[];
}

/** Per piece how many asked, and for what. `sectionOf` gives the member's instrument, or nothing for someone who no longer plays. */
export function summarise(asks: readonly RehearsalAsk[], sectionOf: (email: string) => string | undefined, locale?: string): Map<string, AskSummary> {
	const pieces = new Map<string, Map<string, string[]>>();
	for (const ask of asks) {
		const section = sectionOf(ask.email);
		if (!section) continue;
		const sections = pieces.get(ask.pieceId) ?? new Map<string, string[]>();
		sections.set(section, [...(sections.get(section) ?? []), ask.passage]);
		pieces.set(ask.pieceId, sections);
	}
	return new Map(
		[...pieces].map(([pieceId, sections]) => [
			pieceId,
			{
				total: [...sections.values()].reduce((sum, passages) => sum + passages.length, 0),
				sections: [...sections]
					.filter(([, passages]) => passages.length >= SECTION_FROM)
					.map(([instrument, passages]) => ({
						instrument,
						count: passages.length,
						// Sorted, so their order doesn't tell who asked first.
						passages: [...new Set(passages.filter(Boolean))].sort((a, b) => a.localeCompare(b, locale, { numeric: true }))
					}))
					.sort((a, b) => b.count - a.count || a.instrument.localeCompare(b.instrument, locale))
			}
		])
	);
}
