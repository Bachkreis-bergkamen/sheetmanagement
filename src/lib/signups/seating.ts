import type { SeatingFamily, SeatingSection } from '#lib/music/seating.ts';
import type { ScoredVoice } from '#lib/music/instrumentation.ts';

/**
 * A concert's Bestuhlungsplan from its sign-ups: not the chairs a Besetzung needs, as on a
 * piece's page, but the people who said they come, each on a chair of their section. Whatever
 * the programme needs and nobody has said yes to stays an empty chair, ringed, so the gap shows
 * where it will be on stage.
 */

/** One person who comes (or maybe comes), in the section they play at this date. */
export interface SeatedPerson {
	name: string;
	instrument: string;
	/** Their part number ("Geige 2"), if they gave one. */
	number?: number;
	answer: 'yes' | 'maybe';
}

/** A chair with someone on it, or one the programme needs and nobody has taken. */
export interface RosterChair {
	name?: string;
	answer?: 'yes' | 'maybe';
	/** "Geige 2", "Flöte 1": what the chair plays. */
	part: string;
}

export interface RosterSection {
	id: string;
	instrument: string;
	label: string;
	family: SeatingFamily;
	chairs: RosterChair[];
}

export interface FromSignups {
	people: SeatedPerson[];
	/** The programme's Besetzung, all its pieces together: what is needed. */
	needed: ScoredVoice[];
	/** "Vielleicht" on a chair of their own, or left out. */
	withMaybe: boolean;
	familyOf: (instrument: string) => SeatingFamily | undefined;
	abbr: (instrument: string) => string;
	/** "Geige 2", "Flöte". */
	partName: (instrument: string, number?: number) => string;
	/** What a chair says on hover: the person, and "vielleicht" for a maybe. */
	chairTitle: (chair: RosterChair) => string;
	/** The section's name in its plain title. */
	sectionTitle: (instrument: string, number?: number) => string;
	/** Instruments in the orchestra's order; the rest after them. */
	order: string[];
	/** Two letters of a name, for the chair itself. */
	initials?: (name: string) => string;
}

/** "Anna Beate Meyer" → "AM": first and last name's first letter. */
export function initialsOf(name: string): string {
	const words = name
		.trim()
		.split(/[\s-]+/)
		.filter(Boolean);
	if (!words.length) return '';
	const first = words[0][0] ?? '';
	const last = words.length > 1 ? (words.at(-1)![0] ?? '') : (words[0][1] ?? '');
	return (first + last).toUpperCase();
}

/**
 * The Besetzung of several pieces as one: per instrument every part number any of them has.
 * Soloists are left out: they come with the piece, not from the sign-ups.
 */
export function mergeBesetzung(pieces: ScoredVoice[][]): ScoredVoice[] {
	const merged = new Map<string, Set<number>>();
	for (const voices of pieces) {
		for (const voice of voices) {
			if (voice.solo) continue;
			const numbers = merged.get(voice.instrument) ?? new Set<number>();
			for (const n of voice.numbers) numbers.add(n);
			merged.set(voice.instrument, numbers);
		}
	}
	return [...merged].map(([instrument, numbers]) => ({
		instrument,
		numbers: [...numbers].sort((a, b) => a - b)
	}));
}

/** The violins sit as first and second (and third) violins; every other instrument as one section. */
const SPLIT = 'Geige';

const sectionKey = (instrument: string, number?: number) => (instrument === SPLIT && number ? `${SPLIT}:${number}` : instrument);

/**
 * The roster: per section, the people who come (lowest part first, the sure ones before the
 * maybes, then by name), followed by the empty chairs for parts the programme needs and no one
 * plays. A section the programme needs counts as covered by anyone in it: one chair for a
 * string section, one per part number for the others.
 */
export function rosterFromSignups(input: Pick<FromSignups, 'people' | 'needed' | 'withMaybe' | 'familyOf' | 'partName' | 'order'>): RosterSection[] {
	const family = (instrument: string): SeatingFamily => input.familyOf(instrument) ?? 'sonstige';
	const sections = new Map<string, RosterSection & { people: SeatedPerson[] }>();
	const sectionFor = (instrument: string, number?: number) => {
		const id = sectionKey(instrument, number);
		let section = sections.get(id);
		if (!section) {
			const label = instrument === SPLIT && number ? input.partName(instrument, number) : input.partName(instrument);
			sections.set(
				id,
				(section = {
					id,
					instrument,
					label,
					family: family(instrument),
					chairs: [],
					people: []
				})
			);
		}
		return section;
	};
	for (const person of input.people) {
		if (person.answer === 'maybe' && !input.withMaybe) continue;
		sectionFor(person.instrument, person.number).people.push(person);
	}
	for (const section of sections.values()) {
		section.people.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || (a.answer === b.answer ? 0 : a.answer === 'yes' ? -1 : 1) || a.name.localeCompare(b.name));
		section.chairs = section.people.map((person) => ({
			name: person.name,
			answer: person.answer,
			part: input.partName(person.instrument, person.number)
		}));
	}
	// What the programme needs and no one plays.
	for (const voice of input.needed) {
		if (voice.solo) continue;
		const strings = family(voice.instrument) === 'streicher';
		if (voice.instrument === SPLIT && voice.numbers.length) {
			for (const n of voice.numbers) {
				const section = sections.get(sectionKey(SPLIT, n));
				// Players without a number count for whichever violins are short.
				const loose = sections.get(SPLIT);
				if (section?.people.length) continue;
				if (loose?.people.length) continue;
				sectionFor(SPLIT, n).chairs.push({ part: input.partName(SPLIT, n) });
			}
			continue;
		}
		const present = [...sections.values()].filter((section) => section.instrument === voice.instrument).flatMap((section) => section.people);
		if (strings || !voice.numbers.length) {
			if (!present.length)
				sectionFor(voice.instrument).chairs.push({
					part: input.partName(voice.instrument)
				});
			continue;
		}
		// One chair per part number: the numbered players take theirs, the rest fill the gaps from the top.
		const taken = new Set(present.flatMap((person) => (person.number ? [person.number] : [])));
		let loose = present.filter((person) => !person.number || !voice.numbers.includes(person.number)).length;
		for (const n of voice.numbers) {
			if (taken.has(n)) continue;
			if (loose > 0) {
				loose--;
				continue;
			}
			sectionFor(voice.instrument).chairs.push({
				part: input.partName(voice.instrument, n)
			});
		}
	}
	const rank = new Map(input.order.map((name, i) => [name, i]));
	return [...sections.values()]
		.filter((section) => section.chairs.length)
		.map(({ people: _, ...section }) => section)
		.sort((a, b) => (rank.get(a.instrument) ?? Infinity) - (rank.get(b.instrument) ?? Infinity) || a.id.localeCompare(b.id));
}

/** The roster as the seating engine's sections: a chair per person, the empty ones ringed. */
export function sectionsFromSignups(input: FromSignups): SeatingSection[] {
	return rosterFromSignups(input).map((section) => {
		const number = section.id.startsWith(`${SPLIT}:`) ? Number(section.id.slice(SPLIT.length + 1)) : undefined;
		const empty = section.chairs.some((chair) => !chair.name);
		return {
			id: section.id,
			instrument: section.instrument,
			family: section.family,
			players: section.chairs.length,
			label: number ? `${input.abbr(SPLIT)} ${number}` : input.abbr(section.instrument),
			title: input.sectionTitle(section.instrument, number),
			warn: empty,
			chairs: section.chairs.map((chair) => ({
				warn: !chair.name,
				title: input.chairTitle(chair),
				...(chair.answer === 'maybe' ? { tentative: true as const } : {}),
				...(chair.name && input.initials ? { mark: input.initials(chair.name) } : {})
			}))
		};
	});
}
