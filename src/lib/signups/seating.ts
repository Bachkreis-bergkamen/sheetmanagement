import type { SeatingFamily, SeatingSection } from '#lib/music/seating.ts';
import type { ScoredVoice } from '#lib/music/instrumentation.ts';
import { isVoiceName } from '#lib/music/instrument-label.ts';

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
	/** Put down by hand on the plan, not from the sign-ups: its id there. */
	manual?: string;
}

/**
 * A chair with someone on it, one the programme needs and nobody has taken, or one kept free
 * on purpose (an aisle, room for the harp to get through).
 */
export interface RosterChair {
	name?: string;
	answer?: 'yes' | 'maybe';
	/** "Geige 2", "Flöte 1": what the chair plays. */
	part: string;
	/** Put down by hand: the person's id in the edits. */
	manual?: string;
	/** Kept free on purpose: the chair's id in the edits. */
	free?: string;
}

/** Someone put on the plan by hand: a guest, a helper, an answer given by phone. */
export interface ManualPerson {
	id: string;
	name: string;
	instrument: string;
	number?: number;
	/** Their link opens without signing in (#620) while it carries this key; '' once blocked, missing if they never had one. */
	link?: string;
}

/** A chair kept free in a section, before its chair number `at` (0: the first, at the front). */
export interface FreeChair {
	id: string;
	section: string;
	at: number;
}

/** What the planners changed on a concert's plan by hand. */
export interface SeatingEdits {
	people: ManualPerson[];
	free: FreeChair[];
}

export const NO_EDITS: SeatingEdits = { people: [], free: [] };
const MOST_PEOPLE = 200;
const MOST_FREE = 100;
export const NAME_LENGTH = 80;

/** What the store kept, checked: anything that doesn't fit is left out, never trusted. */
export function readEdits(value: unknown, instruments: ReadonlySet<string>): SeatingEdits {
	const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
	const list = (key: string) => (Array.isArray(record[key]) ? (record[key] as unknown[]) : []);
	const text = (item: Record<string, unknown>, key: string) => (typeof item[key] === 'string' ? (item[key] as string) : '');
	const people = list('people').flatMap((item): ManualPerson[] => {
		if (!item || typeof item !== 'object') return [];
		const entry = item as Record<string, unknown>;
		const [id, name, instrument] = [text(entry, 'id'), text(entry, 'name').trim().slice(0, NAME_LENGTH), text(entry, 'instrument')];
		if (!id || !name || !instruments.has(instrument)) return [];
		const number = Number.isInteger(entry.number) && (entry.number as number) > 0 && (entry.number as number) < 10 ? (entry.number as number) : undefined;
		return [{ id, name, instrument, ...(number ? { number } : {}), ...(typeof entry.link === 'string' ? { link: entry.link.slice(0, 40) } : {}) }];
	});
	const free = list('free').flatMap((item): FreeChair[] => {
		if (!item || typeof item !== 'object') return [];
		const entry = item as Record<string, unknown>;
		const [id, section] = [text(entry, 'id'), text(entry, 'section')];
		const at = Number.isInteger(entry.at) && (entry.at as number) >= 0 ? (entry.at as number) : 0;
		const instrument = section.split(':')[0];
		return id && instruments.has(instrument) ? [{ id, section, at }] : [];
	});
	return { people: people.slice(0, MOST_PEOPLE), free: free.slice(0, MOST_FREE) };
}

/** One change to the edits, as the page sends it. */
export type SeatingChange =
	| { kind: 'addPerson'; id: string; name: string; instrument: string; number?: number }
	| { kind: 'removePerson'; id: string }
	| { kind: 'setLink'; id: string; link: string }
	| { kind: 'addFree'; id: string; section: string; at: number }
	| { kind: 'removeFree'; id: string }
	| { kind: 'moveFree'; id: string; by: number };

/** The edits with one change made; null when it can't be (too many, or nothing to change). */
export function applyChange(edits: SeatingEdits, change: SeatingChange): SeatingEdits | null {
	switch (change.kind) {
		case 'addPerson': {
			const name = change.name.trim().slice(0, NAME_LENGTH);
			if (!name || edits.people.length >= MOST_PEOPLE) return null;
			const person: ManualPerson = { id: change.id, name, instrument: change.instrument, ...(change.number ? { number: change.number } : {}) };
			return { ...edits, people: [...edits.people, person] };
		}
		case 'removePerson':
			return edits.people.some((person) => person.id === change.id) ? { ...edits, people: edits.people.filter((person) => person.id !== change.id) } : null;
		case 'setLink':
			return edits.people.some((person) => person.id === change.id) ? { ...edits, people: edits.people.map((person) => (person.id === change.id ? { ...person, link: change.link } : person)) } : null;
		case 'addFree':
			if (edits.free.length >= MOST_FREE) return null;
			return { ...edits, free: [...edits.free, { id: change.id, section: change.section, at: Math.max(0, change.at) }] };
		case 'removeFree':
			return edits.free.some((chair) => chair.id === change.id) ? { ...edits, free: edits.free.filter((chair) => chair.id !== change.id) } : null;
		case 'moveFree': {
			const found = edits.free.find((chair) => chair.id === change.id);
			if (!found || !change.by) return null;
			return { ...edits, free: edits.free.map((chair) => (chair.id === change.id ? { ...chair, at: Math.max(0, chair.at + Math.sign(change.by)) } : chair)) };
		}
	}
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
	/** Changed by hand: people put down, chairs kept free. */
	edits?: SeatingEdits;
	/** The programme's Besetzung, all its pieces together: what is needed. */
	needed: ScoredVoice[];
	/** "Vielleicht" on a chair of their own, or left out. */
	withMaybe: boolean;
	familyOf: (instrument: string) => SeatingFamily | undefined;
	abbr: (instrument: string) => string;
	/** "Geige 2", "Flöte". */
	partName: (instrument: string, number?: number) => string;
	/** What a chair says on hover: the person, "vielleicht" for a maybe, or that it's kept free. */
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
 * Soloists are left out: they come with the piece, not from the sign-ups. So are the numbered
 * voices of a flexible arrangement, which any instrument may play: no chair is theirs.
 */
export function mergeBesetzung(pieces: ScoredVoice[][]): ScoredVoice[] {
	const merged = new Map<string, Set<number>>();
	for (const voices of pieces) {
		for (const voice of voices) {
			if (voice.solo || isVoiceName(voice.instrument)) continue;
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
export function rosterFromSignups(input: Pick<FromSignups, 'people' | 'edits' | 'needed' | 'withMaybe' | 'familyOf' | 'partName' | 'order'>): RosterSection[] {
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
	const edits = input.edits ?? NO_EDITS;
	const manual = edits.people.map((person): SeatedPerson => ({ ...person, answer: 'yes', manual: person.id }));
	for (const person of [...input.people, ...manual]) {
		if (person.answer === 'maybe' && !input.withMaybe) continue;
		sectionFor(person.instrument, person.number).people.push(person);
	}
	for (const section of sections.values()) {
		section.people.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || (a.answer === b.answer ? 0 : a.answer === 'yes' ? -1 : 1) || a.name.localeCompare(b.name));
		section.chairs = section.people.map((person) => ({
			name: person.name,
			answer: person.answer,
			part: input.partName(person.instrument, person.number),
			...(person.manual ? { manual: person.manual } : {})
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
	// The chairs kept free, each before the chair it was put in front of (or last, if there are fewer now).
	for (const chair of [...edits.free].sort((a, b) => a.at - b.at)) {
		const [instrument, n] = chair.section.split(':');
		const section = sectionFor(instrument, n ? Number(n) : undefined);
		section.chairs.splice(Math.min(chair.at, section.chairs.length), 0, { part: section.label, free: chair.id });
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
		const empty = section.chairs.some((chair) => !chair.name && !chair.free);
		return {
			id: section.id,
			instrument: section.instrument,
			family: section.family,
			players: section.chairs.length,
			label: number ? `${input.abbr(SPLIT)} ${number}` : input.abbr(section.instrument),
			title: input.sectionTitle(section.instrument, number),
			warn: empty,
			chairs: section.chairs.map((chair) => ({
				warn: !chair.name && !chair.free,
				...(chair.free ? { free: true as const } : {}),
				title: input.chairTitle(chair),
				...(chair.answer === 'maybe' ? { tentative: true as const } : {}),
				...(chair.name && input.initials ? { mark: input.initials(chair.name) } : {})
			}))
		};
	});
}
