import type { InstrumentChoice } from '#lib/music/my-parts.ts';

/**
 * Buddies for new members (#667): someone who knows their way around looks after someone new.
 * Members offer, the admins bring two together. It ends by itself once the new one has settled in.
 */
export interface Pair {
	/** The new member's address; everyone has one buddy at most. */
	newcomer: string;
	buddy: string;
	/** ISO time. */
	since: string;
}

/** About a season's start: long enough for the first rehearsals and a concert. */
export const PAIR_DAYS = 120;

export interface Player {
	email: string;
	name: string;
	choices: InstrumentChoice[];
	orchestras: string[];
}

/** 3: the same part, 2: the same instrument, 0: another one. */
function closeness(a: Player, b: Player): number {
	const same = a.choices.filter((choice) => b.choices.some((other) => other.instrument === choice.instrument));
	if (!same.length) return 0;
	const deskmates = same.some((choice) => b.choices.some((other) => other.instrument === choice.instrument && choice.numbers.some((n) => other.numbers.includes(n))));
	return deskmates ? 3 : 2;
}

const together = (a: Player, b: Player) => a.orchestras.some((name) => b.orchestras.includes(name));

/** Who fits a new member best: plays in the same orchestra, then the same part, then has fewest to look after. */
export function rankBuddies<T extends Player>(newcomer: Player, offers: readonly T[], pairs: readonly Pair[]): T[] {
	const busy = (email: string) => pairs.filter((pair) => pair.buddy === email).length;
	return offers
		.filter((offer) => offer.email !== newcomer.email)
		.sort(
			(a, b) =>
				Number(together(newcomer, b)) - Number(together(newcomer, a)) ||
				closeness(newcomer, b) - closeness(newcomer, a) ||
				busy(a.email) - busy(b.email) ||
				a.name.localeCompare(b.name)
		);
}

/** The day a pair ends by itself, "2027-04-24". */
export function pairEnds(since: string): string {
	const day = new Date(since);
	day.setUTCDate(day.getUTCDate() + PAIR_DAYS);
	return day.toISOString().slice(0, 10);
}
