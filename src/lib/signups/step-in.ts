import { currentStatus, isAdminOnly, playsIn, type Member } from '#lib/access/access.ts';
import type { OrchestraConfig } from '#lib/config/index.ts';
import { formatInstrument, parseInstruments } from '#lib/music/my-parts.ts';
import type { Signup } from './signups.ts';

/**
 * Who could take an empty chair on a concert's Bestuhlungsplan (#616): members who haven't said
 * no and aren't on a chair already. The app only finds them; whoever asks, writes themselves.
 */

/** "maybe" said vielleicht, "open" hasn't answered, "other" plays in another of our orchestras. */
export type Why = 'maybe' | 'open' | 'other';

export interface StandIn {
	name: string;
	why: Why;
	/** What they play, first instrument first: "Oboe 1 & 2". */
	plays: { instrument: string; label: string }[];
	/** Their own orchestras, for someone from another one. */
	orchestras?: string[];
}

const ORDER: Why[] = ['maybe', 'open', 'other'];

/**
 * Everyone who could be asked for this concert, whatever they play. `maySee` keeps out members of
 * orchestras the viewer's role doesn't cover.
 */
export function standIns(
	members: Member[],
	answers: Pick<Signup, 'email' | 'answer'>[],
	{ orchestra, today, music, maySee }: { orchestra: string | undefined; today: string; music: OrchestraConfig; maySee: (member: Member) => boolean }
): StandIn[] {
	const answered = new Map(answers.map((signup) => [signup.email, signup.answer]));
	return members
		.flatMap((member): StandIn[] => {
			const answer = answered.get(member.email);
			if (answer === 'yes' || answer === 'no' || isAdminOnly(member) || currentStatus(member, today) !== 'aktiv' || !maySee(member)) return [];
			const plays = parseInstruments(member.instrument ?? '', music).map((choice) => ({ instrument: choice.instrument, label: formatInstrument(choice) }));
			if (!plays.length) return [];
			const why = answer === 'maybe' ? 'maybe' : playsIn(member, orchestra) ? 'open' : 'other';
			return [{ name: member.name, why, plays, ...(why === 'other' ? { orchestras: member.orchestras } : {}) }];
		})
		.sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why) || a.name.localeCompare(b.name, music.locale));
}

/** Families too mixed to stand in for one another: a singer isn't the other singers' oboe. */
const MIXED = new Set(['sonstige', 'partitur', 'gesang']);

/** For one chair: who plays its instrument, and who plays another one of its family (a flute for the oboe). */
export function fitting(people: StandIn[], instrument: string, familyOf: (instrument: string) => string | undefined): { same: StandIn[]; family: StandIn[] } {
	const same = people.filter((person) => person.plays.some((each) => each.instrument === instrument));
	const wanted = familyOf(instrument);
	const family = !wanted || MIXED.has(wanted) ? [] : people.filter((person) => !same.includes(person) && person.plays.some((each) => familyOf(each.instrument) === wanted));
	return { same, family };
}
