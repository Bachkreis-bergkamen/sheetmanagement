import type { OrchestraConfig } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { instrumentLabel } from './instrument-label.ts';
import { bySection, matchParts, voiceName, playedParts, playsOwnVoice, setsFor, standsInFor, type InstrumentChoice } from './my-parts.ts';
import { AD_LIB, createInstrumentMatcher, formatBars, parsePartName, readBars, type BarRange, type InstrumentMatcher } from './part-name.ts';
import { tokenize } from './text.ts';
import type { Part, PieceDetail, VoiceCount } from './types.ts';

/**
 * A piece's Besetzung (#249): the instruments its score is written for, kept as text in the
 * piece's row ("Flöte 1 & 2; Oboe; Geige 1 & 2") and read from the names at the left of the
 * score's first system. Compared with the parts in Drive, it tells a missing part from one
 * the piece simply doesn't have.
 */

/**
 * The words scores use, mostly Italian, in the singular and plural, as the instrument names the
 * part names already know. Longest first, so "clarinetto basso" wins over "clarinetto".
 */
const SCORE_WORDS: [RegExp, string][] = (
	[
		['clarinett[oi] bass[oi]|clarinette basse|bass clarinets?', 'Bassklarinette'],
		['(?:e[b♭]|e[- ]flat|es) clarinets?|clarinett[oi] piccol[oi]', 'Es-Klarinette'],
		['saxophones? soprano|sax(?:ofono|ofoni)? soprano', 'Sopran-Saxophon'],
		['saxophones? alto|sax(?:ofono|ofoni)? (?:contr)?alto', 'Alt-Saxophon'],
		['saxophones? ténor|sax(?:ofono|ofoni)? tenore', 'Tenor-Saxophon'],
		['saxophones? baryton|sax(?:ofono|ofoni)? baritono', 'Bariton-Saxophon'],
		['alto flutes?|flaut[oi] (?:contr)?alt[oi]', 'Altflöte'],
		['flaut[oi] piccol[oi]|piccolo flutes?|flute piccolo', 'Piccolo'],
		['clarinett[oi] (contr)?alt[oi]|clarinette alto|alto clarinets?', 'Altklarinette'],
		['corno inglese|cor anglais|english horn', 'Englischhorn'],
		['contrabbass[oi]|contrebasses?|double bass(es)?|contrabass(es)?', 'Kontrabass'],
		['violoncell[oi]|violoncelles?|cellos?|celli', 'Violoncello'],
		['ottavino|piccolo|petite flûte', 'Piccolo'],
		['flaut[oi]|flûtes?|flutes?', 'Flöte'],
		['obo[ei]|hautbois|oboes?', 'Oboe'],
		['clarinett[oi]|clarinettes?|clarinets?', 'Klarinette'],
		['fagott[oi]|bassons?|bassoons?', 'Fagott'],
		['corn[oi]|cors?|horns?', 'Horn'],
		['tromb[ae]|trompettes?|trumpets?', 'Trompete'],
		['trombon[ei]|trombones?', 'Posaune'],
		['timpani|timbales|timpano', 'Pauke'],
		['violin[oi]|violons?|violins?', 'Geige'],
		// French scores call the violas "Altos"; "Alto" alone is the singer or starts "Alto Saxophone".
		['viol[ae]|altos|alti', 'Viola'],
		['bass[oi]', 'Kontrabass'],
		['pianoforte|piano(?! (?:reduction|score|conductor))', 'Klavier'],
		['arpa|harpe|harp', 'Harfe'],
		['organo|orgue|organ', 'Orgel'],
		['batterie', 'Drumset'],
		['cembalo|clavecin|harpsichord', 'Cembalo']
	] as const
).map(([words, name]) => [new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])`, 'giu'), name]);

/** Joiners scores write between instruments: "Violoncello e Basso". */
const JOINER = /\s+(?:e|et|and|und)\s+/gi;

/** "a 2" (two players from one staff) as the part numbers it means. */
const PLAYERS = /\ba\s*([2-4])\b/gi;

/** Keys as French and Italian scores name them: "Cor en Fa", "Clarinetto in Si♭". */
const SOLFEGE = /(?<!\p{L})(?:en|in)\s+(do|ut|ré|re|mi|fa|sol|la|si)(?!\p{L})(\s*(?:♭|b(?!\p{L})|bémol|bemolle))?/giu;
const SOLFEGE_KEYS: Record<string, string> = { do: 'C', ut: 'C', ré: 'D', re: 'D', mi: 'E', mib: 'Es', fa: 'F', la: 'A', sib: 'B' };

/** An instrument that can play a voice instead: "Bratsche (auch Geige 3)", "Horn (auch Trompete, T. 111–144)" (#457). */
export interface Substitute {
	instrument: string;
	numbers: number[];
	/** Only in these bars; without them, the whole voice. */
	bars?: BarRange[];
}

/** What the Besetzung says about a voice in brackets. */
export interface VoiceMarks {
	/** Who else can play it. */
	subs?: Substitute[];
	/** Not needed to play the piece: "Schlagwerk (ad lib.)". */
	optional?: boolean;
}

export interface ScoredVoice extends VoiceMarks {
	instrument: string;
	/** Part numbers; empty when the instrument has one part. */
	numbers: number[];
	/** A generic part's instruments: "Percussion 1: Triangel & Becken". */
	holds?: string[];
	/** The soloist, out front: "Solo Geige" beside the section's "Geige 1 & 2". */
	solo?: boolean;
	/** The key its parts are written in, when it isn't the instrument's usual one: "Horn 1 & 2 in Es". */
	key?: string;
}

/** The word for a soloist in the Besetzung, as in the part names ("Solo Geige"). */
const SOLO = 'Solo';

const matchers = new WeakMap<object, InstrumentMatcher>();
function matcherFor(config: OrchestraConfig): InstrumentMatcher {
	let matcher = matchers.get(config.instruments);
	if (!matcher) {
		matcher = createInstrumentMatcher(config.instruments);
		matchers.set(config.instruments, matcher);
	}
	return matcher;
}

/** A score's or the sheet's name for instruments in the words the part names know. */
function plain(label: string, config: OrchestraConfig): string {
	const known = new Set(config.instruments.map((instrument) => instrument.name));
	let text = label.replace(PLAYERS, (_, count: string) => Array.from({ length: Number(count) }, (_, i) => i + 1).join(' & '));
	for (const [words, name] of SCORE_WORDS) if (known.has(name)) text = text.replace(words, name);
	text = text.replace(SOLFEGE, (written, tone: string, flat?: string) => {
		const key = SOLFEGE_KEYS[tone.toLowerCase() + (flat ? 'b' : '')];
		return key ? `in ${key}` : written;
	});
	return text.replace(JOINER, ' & ');
}

/** The key a voice is written in, kept only for an instrument with keys and when it isn't its usual one. */
export function unusualKey(instrument: string, key: string | undefined, config: OrchestraConfig): string | undefined {
	const keys = config.instruments.find((each) => each.name === instrument)?.keys;
	return key && keys?.length && key !== keys[0] ? key : undefined;
}

const parse = (label: string, config: OrchestraConfig) => parsePartName(plain(label, config), 'application/pdf', config.naming, matcherFor(config));

/** "auch Geige 3", "oder Klavier", "T. 111–144 auch Trompete": bars before the word go for all it names. */
const ALSO = /^(.*?)(?<!\p{L})(?:auch|oder|also|or)\s+(.+)$/iu;
const BARS_AFTER = /,?\s*(?<!\p{L})((?:T|Takte?|mm?|bars?)\b\.?\s*\d.*)$/iu;

function substitutesIn(text: string, config: OrchestraConfig): Substitute[] {
	const match = ALSO.exec(text.trim());
	if (!match) return [];
	const lead = readBars(tokenize(match[1]), 0)?.bars;
	// Words before it that aren't bars: "Mundstück oder …" says something else.
	if (match[1].trim() && !lead) return [];
	return match[2].split(/\s+(?:oder|or)\s+/i).flatMap((one) => {
		const own = BARS_AFTER.exec(one);
		const bars = own ? readBars(tokenize(own[1]), 0)?.bars : lead;
		return parse(own ? one.slice(0, own.index) : one, config).voices.map(({ instrument, numbers }) => ({ instrument, numbers, ...(bars ? { bars } : {}) }));
	});
}

/** A name without the brackets that say who else plays it or that it is optional, and what they say. */
function readMarks(label: string, config: OrchestraConfig): { name: string; marks: VoiceMarks } {
	const marks: VoiceMarks = {};
	const name = label.replace(/\(([^()]*)\)/g, (bracket, inner: string) => {
		const subs = substitutesIn(inner, config);
		if (!subs.length) return bracket;
		marks.subs = [...(marks.subs ?? []), ...subs];
		return ' ';
	});
	return { name, marks };
}

/** The voices one name stands for: "Flauto I, II" → Flöte 1 and 2. Scores and reductions aren't voices. */
export function voicesOf(label: string, config: OrchestraConfig): ScoredVoice[] {
	const { name, marks } = readMarks(label, config);
	const parsed = parse(name, config);
	if (parsed.kind === 'partitur') return [];
	if (parsed.optional) marks.optional = true;
	if (parsed.replaces) return replacedVoices(parsed);
	// "Stimme 1 & 2" of a flexible arrangement: whoever plays them.
	if (parsed.flex && !parsed.voices.length) return [{ ...flexScored(parsed.flex.numbers, config), ...marks }];
	// "Percussion 1: Triangel & Becken" is one voice of the Besetzung, not three.
	const holder = parsed.voices.find((voice) => voice.holds?.length);
	const voices = (holder ? [holder] : parsed.voices).map(({ transposition, ...voice }) => {
		const key = unusualKey(voice.instrument, transposition, config);
		return { ...voice, ...(key ? { key } : {}), ...marks };
	});
	return parsed.kind === 'solo' ? voices.map((voice) => ({ ...voice, solo: true })) : voices;
}

const flexScored = (numbers: number[], config: OrchestraConfig): ScoredVoice => ({ instrument: voiceName(config)!, numbers: [...numbers] });

/** "Violine 3 für Bratsche" as the Besetzung has it: the viola's voice, which a third violin can play too. */
function replacedVoices({ replaces, voices, optional }: Pick<Part, 'replaces' | 'voices' | 'optional'>): ScoredVoice[] {
	return (replaces ?? []).map(({ instrument, numbers, bars }) => ({
		instrument,
		numbers: [...numbers],
		subs: voices.map((voice) => ({ instrument: voice.instrument, numbers: [...voice.numbers], ...(bars ? { bars } : {}) })),
		...(optional ? { optional } : {})
	}));
}

const sameSub = (a: Substitute, b: Substitute) => a.instrument === b.instrument && String(a.numbers) === String(b.numbers) && String(a.bars) === String(b.bars);
const joinSubs = (a: Substitute[] = [], b: Substitute[] = []) => [...a, ...b.filter((sub) => !a.some((known) => sameSub(known, sub)))];

/**
 * A voice with a stand-in and the same voice without one are one: "Bratsche; Bratsche (auch Geige 3)"
 * is the second, and "Horn 1 & 2; Horn 2 (auch Trompete)" is "Horn 1; Horn 2 (auch Trompete)".
 */
function joinReplaced(voices: ScoredVoice[]): ScoredVoice[] {
	const left = voices.map((voice) => ({ ...voice }));
	const gone = new Set<ScoredVoice>();
	for (const voice of left) {
		if (!voice.subs || voice.solo || voice.holds) continue;
		const plain = left.find((other) => !other.subs && !other.solo && !other.holds && !gone.has(other) && other.instrument === voice.instrument && other.key === voice.key && other.optional === voice.optional);
		if (!plain) continue;
		if (!voice.numbers.length) {
			plain.subs = voice.subs;
			gone.add(voice);
		} else if (plain.numbers.length) {
			plain.numbers = plain.numbers.filter((n) => !voice.numbers.includes(n));
			if (!plain.numbers.length) gone.add(plain);
		}
	}
	return left.filter((voice) => !gone.has(voice));
}

/**
 * Voices of one instrument together, numbers merged: "Violino I" and "Violino II" → Geige 1 & 2.
 * A generic part naming its instruments stays apart, its instruments merged instead:
 * "Percussion 1: Triangel" and "Percussion 1: Becken" → Percussion 1: Triangel & Becken.
 */
export function merge(voices: ScoredVoice[]): ScoredVoice[] {
	const merged = new Map<string, ScoredVoice>();
	for (const { instrument, numbers, holds, solo, key: written, subs, optional } of voices) {
		// The soloist stays apart from the section of the same instrument, a part in another key too,
		// and one that is optional or that others can play.
		const key = (solo ? 'solo|' : '') + (holds?.length ? `${instrument}|${[...numbers].sort().join(',')}` : instrument) + (written ? `|${written}` : '') + (optional ? '|ad lib.' : '') + (subs ? `|also ${[...numbers].sort().join(',')}` : '');
		const known = merged.get(key) ?? {
			instrument,
			numbers: [],
			...(holds?.length ? { holds: [] } : {}),
			...(solo ? { solo } : {}),
			...(written ? { key: written } : {}),
			...(optional ? { optional } : {})
		};
		if (subs) known.subs = joinSubs(known.subs, subs);
		for (const number of numbers) if (!known.numbers.includes(number)) known.numbers.push(number);
		for (const held of holds ?? []) if (!known.holds!.includes(held)) known.holds!.push(held);
		merged.set(key, known);
	}
	return joinReplaced([...merged.values()].map((voice) => ({ ...voice, numbers: voice.numbers.sort((a, b) => a - b) })));
}

/**
 * The instruments a text on a page names, empty when it is something else: a sentence that
 * mentions one ("not available, you may wish to assign the snare part …") has other words too.
 */
export function namedInstruments(text: string, config: OrchestraConfig): string[] {
	if (text.length > 80) return [];
	// What is in brackets explains the name ("Timpani (G, C, D)"), and a list may go on in the next line.
	const parsed = parse(text.replace(/\([^)]*(?:\)|$)/g, ' '), config);
	const other = parsed.unrecognized.filter((word) => /\p{L}{2}/u.test(word)).length;
	return parsed.kind === 'partitur' || other > 1 || (other && text.length > 40) ? [] : parsed.instruments;
}

/** "Stimme 1 bis 5" → "Stimme 1 & 2 & 3 & 4 & 5". */
const withRanges = (text: string) =>
	text.replace(/\b(\d{1,2}) (?:bis|to) (\d{1,2})\b/gi, (range, from, to) => {
		const count = Number(to) - Number(from) + 1;
		return count > 1 && count <= 12 ? Array.from({ length: count }, (_, i) => Number(from) + i).join(' & ') : range;
	});

/** The Besetzung as written in the piece's row; names that aren't instruments are left out. */
export function readInstrumentation(text: string | undefined, config: OrchestraConfig): ScoredVoice[] {
	return merge(withRanges(text ?? '').split(/[;\n]+/).flatMap((entry) => (entry.trim() ? voicesOf(entry, config) : [])));
}

/** Entries of the Besetzung that name no instrument the app knows: kept as written when it's edited. */
export function unreadEntries(text: string | undefined, config: OrchestraConfig): string[] {
	return (text ?? '')
		.split(/[;\n]+/)
		.map((entry) => entry.trim())
		.filter((entry) => entry && !voicesOf(entry, config).length);
}

/** The Besetzung written back as the sheet keeps it: "Flöte 1 & 2; Oboe", then what wasn't read. */
export function writeInstrumentation(voices: ScoredVoice[], unread: string[] = []): string {
	return [...merge(voices.filter((voice) => voice.instrument)).map(voiceText), ...unread].join('; ');
}

/**
 * A line as text recognition reads it, with its usual slips undone: "|" and "l" for the Roman
 * I ("Violino |", "Corni 1. Il."), and "a 2" run into the word before ("Oboia 2", "in Ba 2").
 */
export function tidyRecognised(line: string): string {
	return line
		.replace(/\|/g, 'I')
		.replace(/(?<![\p{L}])(?:Il|lI|ll|Ill|lll)(?![\p{L}])/gu, (match) => 'I'.repeat(match.length))
		.replace(/(?<=\p{L}*(?:i|(?<![\p{L}])[A-H]))a\s+([2-4])(?!\d)/gu, ' a $1');
}

const numbered = (instrument: string, numbers: number[]) => [instrumentLabel(instrument), numbers.join(' & ')].filter(Boolean).join(' ');

/** " (auch Geige 3) (ad lib.)": what a voice's brackets say, read again by readInstrumentation. */
export function marksText({ subs, optional }: VoiceMarks): string {
	const also = subs?.map((sub) => numbered(sub.instrument, sub.numbers) + (sub.bars ? `, ${formatBars(sub.bars)}` : '')).join(` ${t.instruments.or} `);
	return (also ? ` (${t.instruments.also} ${also})` : '') + (optional ? ` (${AD_LIB})` : '');
}

/** "Flöte 1 & 2", "Horn 1 & 2 in Es", "Bratsche (auch Geige 3)", with the deployment's label for the instrument. */
export function voiceText({ instrument, numbers, holds, solo, key, subs, optional }: ScoredVoice): string {
	const name = solo ? `${SOLO} ${instrumentLabel(instrument)}` : instrumentLabel(instrument);
	const text = (numbers.length ? `${name} ${numbers.join(' & ')}` : name) + (key ? ` in ${key}` : '');
	return (holds?.length ? `${text}: ${holds.map(instrumentLabel).join(' & ')}` : text) + marksText({ subs, optional });
}

/**
 * One instrument of the Besetzung as the picker shows it: its numbers, and for a generic part
 * the instruments each of them names (number 0: the part without a number).
 */
export interface PickedVoice {
	instrument: string;
	numbers: number[];
	held: Record<number, string[]>;
	/** It has a soloist ("Solo Geige"). */
	solo?: boolean;
	/** With a soloist: the section plays too, also without numbers ("Solo Flöte; Flöte"). */
	tutti?: boolean;
	/** The key, when it isn't the instrument's usual one ("Es" for a horn). */
	key?: string;
	/**
	 * Numbers written in another key than `key` ("Horn 1 & 2; Horn 3 & 4 in Es"), "" for the usual
	 * one; number 0 is the part without a number.
	 */
	keyOf?: Record<number, string>;
	/** The soloist's key when it isn't `key`, "" for the usual one. */
	soloKey?: string;
	/** Per number (0: the part without one; SOLOIST: the soloist): who else plays it, and whether it is optional (#457). */
	marks?: Record<number, VoiceMarks>;
}

/** The soloist's place in PickedVoice.marks, which no part number takes. */
const SOLOIST = -1;
const marksOf = ({ subs, optional }: VoiceMarks): VoiceMarks | undefined => (subs || optional ? { ...(subs ? { subs } : {}), ...(optional ? { optional } : {}) } : undefined);

/** The Besetzung's voices as the picker shows them, one per instrument. */
export function pickedVoices(voices: ScoredVoice[]): PickedVoice[] {
	const picked = new Map<string, PickedVoice>();
	for (const { instrument, numbers, holds, solo, key, ...rest } of voices) {
		const known = picked.get(instrument);
		const voice: PickedVoice = known ?? { instrument, numbers: [], held: {}, ...(key ? { key } : {}) };
		const marks = marksOf(rest);
		if (marks) for (const number of solo ? [SOLOIST] : numbers.length ? numbers : [0]) voice.marks = { ...voice.marks, [number]: marks };
		// The first voice gives the row its key; one in another key keeps its own, number by number.
		const other = (key ?? '') !== (voice.key ?? '');
		if (solo) {
			voice.solo = true;
			if (other) voice.soloKey = key ?? '';
			picked.set(instrument, voice);
			continue;
		}
		if (other) for (const number of numbers.length ? numbers : [0]) voice.keyOf = { ...voice.keyOf, [number]: key ?? '' };
		voice.tutti = true;
		for (const number of numbers) if (!voice.numbers.includes(number)) voice.numbers.push(number);
		if (holds?.length) for (const number of numbers.length ? numbers : [0]) voice.held[number] = [...new Set([...(voice.held[number] ?? []), ...holds])];
		picked.set(instrument, voice);
	}
	return [...picked.values()].map(({ tutti, ...voice }) => ({
		...voice,
		// Only a soloist needs to say whether the section plays too.
		...(voice.solo ? { tutti: !!tutti } : {}),
		numbers: voice.numbers.sort((a, b) => a - b)
	}));
}

/** The picker's voices back as the Besetzung's: a generic part once per number that names instruments. */
export function scoredVoices(picked: PickedVoice[]): ScoredVoice[] {
	return picked.flatMap(({ instrument, numbers, held, solo, tutti, key, keyOf, soloKey, marks }): ScoredVoice[] => {
		const keyed = (written: string | undefined) => (written ? { key: written } : {});
		const keyFor = (number: number) => (keyOf?.[number] !== undefined ? keyOf[number] : key);
		/** Numbers in one key and with the same marks together, in the order of their first number: "Horn 1 & 2; Horn 3 & 4 in Es". */
		const byKey = (list: number[]): ScoredVoice[] => {
			const groups = new Map<string, ScoredVoice>();
			for (const number of list.length ? list : [0]) {
				const said = marksOf(marks?.[number] ?? {});
				const same = JSON.stringify([keyFor(number) ?? '', said ?? null]);
				const group = groups.get(same) ?? { instrument, numbers: [], ...keyed(keyFor(number)), ...said };
				if (number) group.numbers.push(number);
				groups.set(same, group);
			}
			return [...groups.values()];
		};
		const soloist: ScoredVoice[] = solo ? [{ instrument, numbers: [], solo: true, ...keyed(soloKey !== undefined ? soloKey : key), ...marks?.[SOLOIST] }] : [];
		// A soloist alone ("Solo Klavier") unless the section has parts or is said to play.
		if (solo && !tutti && !numbers.length && !held[0]?.length) return soloist;
		const keys = numbers.length ? numbers : [0];
		const naming = keys.filter((number) => held[number]?.length);
		if (!naming.length) return [...soloist, ...byKey(numbers)];
		const plain = keys.filter((number) => !naming.includes(number) && number > 0);
		return ([
			...soloist,
			...naming.map((number) => ({ instrument, numbers: number ? [number] : [], holds: [...held[number]], ...keyed(keyFor(number)), ...marksOf(marks?.[number] ?? {}) })),
			...(plain.length ? byKey(plain) : [])
		] as ScoredVoice[]).sort((a, b) => Number(!a.solo) - Number(!b.solo) || (a.numbers[0] ?? 0) - (b.numbers[0] ?? 0));
	});
}

/**
 * The Besetzung from the parts there are, for a piece without a score to read it from: each
 * part's instruments with their numbers, merged ("Flöte 1", "Flöte 2" → Flöte 1 & 2). A generic
 * part keeps what it names ("Percussion 1: Triangel & Becken"); scores, recordings and files
 * without an instrument drop out. A part that stands in for another goes with that one's voice:
 * "Viola", "Violine 3 für Bratsche" → Bratsche (auch Geige 3). Empty when no part names an instrument.
 */
export function instrumentationFromParts(parts: Pick<Part, 'kind' | 'voices' | 'flex' | 'replaces' | 'optional'>[], config: OrchestraConfig): string {
	const voices = parts.flatMap((part): ScoredVoice[] => {
		if (part.kind === 'partitur' || part.kind === 'audio' || part.kind === 'sonstiges') return [];
		if (part.replaces?.length) return replacedVoices(part);
		if (part.flex && !part.voices.length) return [{ ...flexScored(part.flex.numbers, config), ...(part.optional ? { optional: true } : {}) }];
		// "Percussion 1: Triangel & Becken" is one voice of the Besetzung, not three.
		const holder = part.voices.find((voice) => voice.holds?.length);
		const own = (holder ? [holder] : part.voices).map(({ instrument, numbers, holds, transposition }) => {
			// "Horn 1 in Es": the key goes along, as from a score, unless it is the usual one.
			const key = unusualKey(instrument, transposition, config);
			return { instrument, numbers: [...numbers], ...(holds?.length ? { holds: [...holds] } : {}), ...(key ? { key } : {}), ...(part.optional ? { optional: true } : {}) };
		});
		return part.kind === 'solo' ? own.map((voice) => ({ ...voice, solo: true })) : own;
	});
	return merge(voices).map(voiceText).join('; ');
}

const overlap = (a: number[], b: number[]) => !a.length || !b.length || a.some((n) => b.includes(n));

/**
 * Who can play a whole voice instead, by the Besetzung: not for some bars only, and not a piano
 * of its own beside "Harfe (auch Klavier)", which has its own voice to play.
 */
const wholeSubs = (subs: Substitute[] = [], voices: ScoredVoice[]) =>
	subs.filter((sub) => !sub.bars && !voices.some((voice) => voice.instrument === sub.instrument && overlap(sub.numbers, voice.numbers)));

/**
 * The parts a player can take when there is none of their own (#548): those named for it
 * ("Geige III für Bratsche"), else those of an instrument the Besetzung names ("Bratsche (auch
 * Geige 3)"). Each movement on its own; none where the player has a part, own or shared, and none
 * that covers only some bars. Offered, never chosen for them: the clef may be another.
 */
export function standInParts(parts: Part[], choice: InstrumentChoice, config: OrchestraConfig, instrumentation?: string): Part[] {
	const ready = (part: Part) => part.status === 'ok';
	return bySection(parts).flatMap((section) => {
		const match = matchParts(section, choice, config);
		if ([...match.own, ...match.shared].some(ready)) return [];
		const wanted = choice.numbers.length ? choice.numbers : [undefined];
		const named = section.filter((part) => ready(part) && wanted.some((number) => standsInFor(part, choice.instrument, number)));
		if (named.length) return named;
		const voices = readInstrumentation(instrumentation, config);
		const subs = voices.flatMap((voice) => (voice.instrument === choice.instrument && overlap(voice.numbers, choice.numbers) ? wholeSubs(voice.subs, voices) : []));
		const found = subs.flatMap((sub) => matchParts(section, sub, config).own.filter((part) => ready(part) && playsOwnVoice(part, sub)));
		return [...new Set(found)];
	});
}

/** A collective instrument ("Percussion", "Mallet Percussion") and what its part may have in it. */
interface Collective {
	/** Any percussion, not only one set like the mallets. */
	general: boolean;
	instruments: string[];
}

const collectives = new WeakMap<object, Map<string, Collective>>();
/** The orchestra's collective instruments, worked out once: every piece of the archive asks. */
function collectivesOf(config: OrchestraConfig): Map<string, Collective> {
	let known = collectives.get(config.instruments);
	if (!known) {
		known = new Map();
		for (const { name, holds = [] } of config.instruments) {
			const sets = setsFor(name, config);
			if (!sets.length) continue;
			const own = sets.filter((set) => set.instruments.includes(name));
			const instruments = own.length ? own.flatMap((set) => set.instruments) : [...sets.flatMap((set) => set.instruments), ...holds];
			// Never its own kind: "Mallet Percussion 1" says nothing about the second player's part.
			known.set(name, { general: !own.length, instruments: instruments.filter((instrument) => instrument !== name) });
		}
		collectives.set(config.instruments, known);
	}
	return known;
}

/**
 * The instruments a collective part may well have in it although its name doesn't say so: a file
 * "Percussion" or "Schlagwerk" is where the score's triangle and bass drum are printed, one called
 * "Mallet Percussion" has the mallets. Where the Besetzung spells what its percussion plays
 * ("Percussion: Triangel & Becken; Mallet Percussion: Glockenspiel"), the part is only that, and
 * the glockenspiel's is still missing.
 */
function heldUnnamed(voices: ScoredVoice[], parts: Part[], config: OrchestraConfig): Set<string> {
	const known = collectivesOf(config);
	const general = voices.filter((voice) => known.get(voice.instrument)?.general);
	const spelled = general.length > 0 && general.every((voice) => voice.holds?.length);
	const unnamed = parts.filter((part) => part.status !== 'missing').flatMap((part) => part.voices.filter((voice) => !voice.holds?.length));
	return new Set(
		unnamed.flatMap(({ instrument }) => {
			const collective = known.get(instrument);
			return collective?.general && spelled ? general.flatMap((voice) => voice.holds!) : (collective?.instruments ?? []);
		})
	);
}

/**
 * The voices of the Besetzung without a part to play from. A part for several instruments
 * ("Violoncello & Kontrabass") or a shared one ("C-Stimmen") counts for each it covers. An
 * optional voice is never missing, and one that a stand-in plays whole isn't either (#457); a
 * stand-in for some bars is named with the voice that's still missing: "Horn (auch Trompete, T. 111–144)".
 * Percussion that a collective part may have in it isn't missing either (see heldUnnamed).
 */
export function missingVoices(voices: ScoredVoice[], parts: Part[], config: OrchestraConfig): ScoredVoice[] {
	const covered = (choice: InstrumentChoice) => {
		const match = matchParts(parts, choice, config);
		return match.own.some((part) => playsOwnVoice(part, choice)) || match.shared.length > 0;
	};
	const unnamed = heldUnnamed(voices, parts, config);
	/** By a collective part, or, for a collective voice, by its instruments' own parts ("Glockenspiel"). */
	const collected = (instrument: string, holds: string[] = []) =>
		unnamed.has(instrument) || (holds.length > 0 && holds.every((held) => matchParts(parts, { instrument: held, numbers: [] }, config).own.length > 0));
	/** By a part named for it ("Violine 3 für Bratsche"), or by one the Besetzung names ("Bratsche (auch Geige 3)"). */
	const replaced = (instrument: string, number: number, subs: Substitute[] = []) =>
		parts.some((part) => standsInFor(part, instrument, number)) ||
		wholeSubs(subs, voices).some((sub) => covered({ instrument: sub.instrument, numbers: sub.numbers }));
	/** Who plays some bars of it. */
	const inParts = (instrument: string, numbers: number[]) =>
		parts.flatMap((part) =>
			(part.replaces ?? [])
				.filter((voice) => voice.bars && voice.instrument === instrument && (!voice.numbers.length || !numbers.length || voice.numbers.some((n) => numbers.includes(n))))
				.flatMap(({ bars }) => part.voices.map((voice): Substitute => ({ instrument: voice.instrument, numbers: voice.numbers, bars })))
		);
	return voices.flatMap(({ instrument, numbers, holds, solo, subs, optional }): ScoredVoice[] => {
		if (optional) return [];
		if (!solo && collected(instrument, holds)) return [];
		if (solo) {
			// The soloist's own part, or the instrument's only one when the section doesn't play.
			const own = parts.some((part) => part.kind === 'solo' && part.instruments.includes(instrument));
			const alone = !voices.some((voice) => voice.instrument === instrument && !voice.solo) && covered({ instrument, numbers: [] });
			return own || alone ? [] : [{ instrument, numbers: [], solo }];
		}
		const missing = (numbers.length ? numbers : [0]).filter((number) => !covered({ instrument, numbers: number ? [number] : [] }) && !replaced(instrument, number, subs));
		if (!missing.length) return [];
		const partly = joinSubs([], inParts(instrument, missing.filter((number) => number > 0)));
		return [{ instrument, numbers: missing.filter((number) => number > 0), ...(holds ? { holds } : {}), ...(partly.length ? { subs: partly } : {}) }];
	});
}

/** The voices less those someone has already reported missing ("Klarinette II"), so they're listed once. */
export function withoutReported(voices: ScoredVoice[], reported: string[], config: OrchestraConfig): ScoredVoice[] {
	const known = reported.flatMap((label) => voicesOf(label, config));
	return voices.flatMap((voice) => {
		const same = known.filter((each) => each.instrument === voice.instrument && !!each.solo === !!voice.solo);
		if (!same.length) return [voice];
		if (!voice.numbers.length || same.some((each) => !each.numbers.length)) return [];
		const numbers = voice.numbers.filter((number) => !same.some((each) => each.numbers.includes(number)));
		return numbers.length ? [{ ...voice, numbers }] : [];
	});
}

/** One per part number: "Geige 1 & 2" are two voices, "Oboe" is one. */
const countVoices = (voices: ScoredVoice[]) => voices.reduce((sum, { numbers }) => sum + Math.max(1, numbers.length), 0);

/**
 * How many voices of a piece's Besetzung have a part to play from, in the section people play.
 * A placeholder (FEHLT) or an empty file (LEER) is none; optional voices don't count, and the
 * score isn't a voice. Undefined when nobody can tell: no Besetzung the app can read, or no parts.
 */
export function voiceCount(
	detail: Pick<PieceDetail, 'parts' | 'sections'>,
	instrumentation: string | undefined,
	config: OrchestraConfig
): VoiceCount | undefined {
	if (!detail.parts.length || !instrumentation?.trim()) return undefined;
	const voices = readInstrumentation(instrumentation, config);
	const total = countVoices(voices.filter((voice) => !voice.optional));
	if (!total) return undefined;
	const parts = playedParts(detail).filter((part) => part.status !== 'missing' && part.status !== 'empty');
	return { there: total - countVoices(missingVoices(voices, parts, config)), total };
}

/**
 * Whether the Besetzung has a voice for the instrument (#506): false for a flute in a string
 * serenade, so Meine Noten says "doesn't play here" instead of "part missing". Undefined while
 * the Besetzung is empty or names no instrument the app knows: then nobody can tell.
 */
export function scoredFor(instrumentation: string | undefined, instrument: string, config: OrchestraConfig): boolean | undefined {
	const voices = readInstrumentation(instrumentation, config);
	if (!voices.length) return undefined;
	// Numbered voices are for whoever the orchestra's table gives one.
	if (voices.some((voice) => voice.instrument === voiceName(config)) && Object.keys(config.flexVoices ?? {}).some((player) => player.replace(/ \d+$/, '') === instrument)) return true;
	return voices.some((voice) => voice.instrument === instrument || !!voice.holds?.includes(instrument) || !!voice.subs?.some((sub) => sub.instrument === instrument));
}
