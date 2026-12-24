import type { OrchestraConfig } from '#lib/config/index.ts';
import { merge, namedInstruments, readInstrumentation, tidyRecognised, voicesOf, voiceText, type ScoredVoice } from './instrumentation.ts';
import { readScoreNames, type ScoreNames, type ScorePage } from './score-names.ts';
import { distance } from './text.ts';

/**
 * The Besetzung read from a score's pages (#249) and completed from the parts there are: the
 * score says which instruments play, the parts how many voices each of them has.
 */

/** The words scores use that aren't among the instruments' own names, for undoing slips of text recognition. */
const SCORE_VOCABULARY =
	'flauto flauti ottavino oboi clarinetto clarinetti fagotto fagotti contrafagotto corno corni inglese tromba trombe trombone tromboni ' +
	'timpani violino violini viole violoncello violoncelli contrabbasso contrabbassi contrabasso contrabassi basso bassi arpa organo cembalo pianoforte ' +
	'flûte flûtes hautbois clarinette clarinettes basson bassons trompette trompettes altos violoncelle violoncelles contrebasse contrebasses optional suspended';

const vocabularies = new WeakMap<object, Set<string>>();
function vocabulary(config: OrchestraConfig): Set<string> {
	let words = vocabularies.get(config.instruments);
	if (!words) {
		const names = config.instruments.flatMap((instrument) => [instrument.name, ...(instrument.aliases ?? [])]);
		words = new Set([...names, SCORE_VOCABULARY].flatMap((name) => name.toLowerCase().split(/[^\p{L}]+/u)).filter((word) => word.length >= 4));
		vocabularies.set(config.instruments, words);
	}
	return words;
}

/** A name as text recognition reads it, with its slips undone: "IstViolin", "HorninF", "Violin 111", "Trombonc". */
export function tidyName(text: string, config: OrchestraConfig): string {
	const known = vocabulary(config);
	return tidyRecognised(text)
		.replace(/(?<!\p{L})([BE])\s?(?:♭|\sb(?!\p{L}))/gu, '$1b ')
		// The flat sign after a key, "B>" or "8p Trumpet"; a bracket read as a brace.
		.replace(/(?<![\p{L}\d])([BE8])(?:\s?[>»♭}]|[pP])(?=\s|\)|$)/gu, (_, key: string) => (key === '8' ? 'Bb' : `${key}b`))
		.replace(/(?<![\p{L}\d])(?:8b|B[yaspohr])(?=\s\p{Lu}|\s*$|\s\d)/gu, 'Bb')
		// Cut off where the staves begin.
		.replace(/bass cl\p{L}*\s*$/iu, 'Bass Clarinet')
		// Players of a string section, "Violin II (16)", aren't a part number.
		.replace(/\(\d+\)/g, '')
		.replace(/(?<=violin\s)(?:It|IT)(?!\p{L})/giu, 'II')
		.replace(/(?<=violin\s)II[TI](?!\p{L})/giu, 'III')
		.replace(/^[{[]\s*/, '(')
		.replace(/(?<![\p{L}\d])[Iil]st(?=\s|\p{Lu})/gu, '1st')
		.replace(/(\d(?:st|nd|rd|th))(?=\p{Lu})/gu, '$1 ')
		.replace(/(?<=\p{Ll}{3})\s?in\s?([A-H][b♭]?)(?!\p{L})/gu, ' in $1')
		.replace(/(?<=\p{L}[\s\d.,&]*)(?<!\d)1{2,3}(?!\d)/gu, (ones) => 'I'.repeat(ones.length))
		.replace(/\p{L}{5,}/gu, (word) => {
			const lower = word.toLowerCase();
			if (known.has(lower)) return word;
			// "Violinl", "ViolinII" run together.
			const numbered = /^(\p{L}{4,}?)([Il]{1,3})$/u.exec(word);
			if (numbered && known.has(numbered[1].toLowerCase())) return `${numbered[1]} ${'I'.repeat(numbered[2].length)}`;
			const slips = word.length >= 9 ? 2 : 1;
			return [...known].find((each) => Math.abs(each.length - word.length) <= slips && each[0] === lower[0] && distance(each, lower) <= slips) ?? word;
		});
}

/** "3rd Violin (Viola T.C.)", "Viola (Violin III)": the violas' voice in the violins' clef, for a violin to play. */
const VIOLIN_FOR_VIOLA = /^(?=.*(?:3rd|3|III).*)(?=.*viol(?:in|ine|ino)(?!\p{L}))(?=.*(?:viola|bratsche)).*\(|^.*violin.*\(.*replac\p{L}*\s+viola/iu;

function voicesOfName(label: string, config: OrchestraConfig): ScoredVoice[] {
	if (VIOLIN_FOR_VIOLA.test(label)) return voicesOf('Viola (auch Geige 3)', config);
	// The notes the timpani are tuned to aren't keys or parts.
	const name = label
		.replace(/(timpani|pauken?)\s*\([^)]*\)?/iu, '$1')
		// What a percussion part holds, as the Besetzung writes it: "Percussion: Triangle, Cymbals".
		.replace(/(percussion|schlagwerk|schlagzeug)((?:\s+(?:\d|[IV]+))?)\s*\((?!optional)/iu, '$1$2: ');
	return voicesOf(name, config);
}

/** Names in the plural: "Flutes I" has a second flute whose number wasn't read. */
const PLURAL = /(?<!\p{L})(?:flutes|flauti|flöten|oboes|oboi|oboen|clarinets|clarinetti|klarinetten|bassoons|fagotti|fagotte|horns|corni|hörner|trumpets|trombe|trompeten|violins|violini|violinen)(?!\p{L})/iu;

/** Every instrument's numbers over the whole Besetzung, whatever else is said about its voices. */
const numbersOf = (voices: ScoredVoice[], instrument: string) =>
	[...new Set(voices.filter((voice) => voice.instrument === instrument && !voice.solo).flatMap((voice) => voice.numbers))].sort((a, b) => a - b);

/** The numbers missing below the highest, when there are no more of them than of the ones named: 2 → 1; 1 and 3 → 2. */
function gapsIn(numbers: number[]): number[] | undefined {
	const gaps = Array.from({ length: numbers.at(-1) ?? 0 }, (_, i) => i + 1).filter((number) => !numbers.includes(number));
	return gaps.length <= numbers.length ? gaps : undefined;
}

/** Instruments an orchestra has several voices of; a lone "2" beside the cello is something else on the page. */
const hasVoices = (instrument: string, config: OrchestraConfig) => {
	const { family, holds, name } = config.instruments.find((each) => each.name === instrument) ?? {};
	return name === 'Geige' || family === 'holz' || family === 'blech' || family === 'gesang' || !!holds?.length;
};

/**
 * Part numbers as a Besetzung can have them. Where there is a second clarinet there is a first
 * one, whose name wasn't read or whose part isn't in the archive. A lone 8 is no part number at
 * all: numbers read off a page without the ones below are dropped, those of files kept.
 */
function sensibleNumbers(voices: ScoredVoice[], from: 'page' | 'files', config: OrchestraConfig): ScoredVoice[] {
	const missing = new Map<string, number[]>();
	const wrong = new Set<string>();
	for (const instrument of new Set(voices.map((voice) => voice.instrument))) {
		const numbers = numbersOf(voices, instrument);
		const gaps = gapsIn(numbers);
		// A lone "I" is as good as no number, and as often a bar line beside the name.
		const unlikely = from === 'page' && (numbers.join() === '1' || (!hasVoices(instrument, config) && !!gaps?.length));
		if (from === 'page' && (!gaps || unlikely)) wrong.add(instrument);
		else if (gaps?.length) missing.set(instrument, gaps);
	}
	return merge(
		voices.flatMap((voice): ScoredVoice[] => {
			if (wrong.has(voice.instrument)) return [{ ...voice, numbers: [] }];
			const numbers = voice.solo ? undefined : missing.get(voice.instrument);
			if (!numbers) return [voice];
			missing.delete(voice.instrument);
			return [{ instrument: voice.instrument, numbers, ...(voice.key ? { key: voice.key } : {}) }, voice];
		})
	);
}

const isSaxophone = (instrument: string) => /-Saxophon$/.test(instrument);

/**
 * "Alto" and "Tenor" without a singer beside them: what is left of "Alto Saxophone" on two
 * lines, else of the trombones' "Alto, Tenore, Basso".
 */
function withoutLoneSingers(voices: ScoredVoice[]): ScoredVoice[] {
	const named = new Set(voices.map((voice) => voice.instrument));
	if (['Sopran', 'Chor', 'Frauenchor', 'Männerchor', 'Gesang'].some((singers) => named.has(singers))) return voices;
	const saxophones = [...named].some((instrument) => /saxophon$/i.test(instrument));
	return voices.flatMap((voice) => {
		if (voice.solo || !['Alt', 'Tenor', 'Bassstimme'].includes(voice.instrument)) return [voice];
		return saxophones && voice.instrument !== 'Bassstimme' ? [{ ...voice, instrument: `${voice.instrument}-Saxophon` }] : [];
	});
}

/** "Saxophone" says nothing more where the alto and tenor saxophones are named. */
const withoutGeneralSaxophone = (voices: ScoredVoice[], others: ScoredVoice[] = []) =>
	[...voices, ...others].some((voice) => isSaxophone(voice.instrument)) ? voices.filter((voice) => voice.solo || voice.instrument !== 'Saxophon') : voices;

/** The voices the score lacks, each behind the instrument that comes before it in the orchestra's order. */
function putInOrder(score: ScoredVoice[], extra: ScoredVoice[], config: OrchestraConfig): ScoredVoice[] {
	const order = new Map(config.instruments.map((instrument, i) => [instrument.name, i]));
	const place = (voice: ScoredVoice) => order.get(voice.instrument) ?? Infinity;
	const all = [...score];
	for (const voice of [...extra].sort((a, b) => place(a) - place(b))) {
		let before = -1;
		all.forEach((each, i) => {
			if (place(each) <= place(voice) && (before < 0 || place(each) >= place(all[before]))) before = i;
		});
		all.splice(before + 1, 0, voice);
	}
	return all;
}

/** Text recognition's guesses at notes and lines, unless the word is one a score uses. */
const UNSURE = 30;

/**
 * The Besetzung from a page of a score, in the score's order: from the list of parts on the
 * cover, else from the names beside the first staves. Undefined when the page has neither, so
 * the reader can go on with the next one.
 */
export function voicesFromPage(page: ScorePage, config: OrchestraConfig): { kind: ScoreNames['kind']; voices: ScoredVoice[] } | undefined {
	const known = vocabulary(config);
	const isKnown = (text: string) => tidyName(text, config).split(/[^\p{L}]+/u).some((word) => known.has(word.toLowerCase()));
	const words = page.words
		.map((word) => ({ ...word, text: word.text.trim() }))
		.filter((word) => word.text && ((word.confidence ?? 100) > UNSURE || isKnown(word.text)));
	const names = readScoreNames({ ...page, words }, (text) => namedInstruments(tidyName(text, config), config));
	if (!names) return undefined;

	const labels = names.labels.map((label) => tidyName(label, config));
	const read = labels.flatMap((label, i) => {
		// French scores call the viola "Alto", below the violins; elsewhere it is the singer.
		if (/^altos?$/iu.test(label) && /violons?|violin/iu.test(labels[i - 1] ?? '')) return voicesOf('Viola', config);
		// "Alto, Tenore, Basso" beside the trombones' staves name their parts, not singers.
		if (/^(?:alto|tenore|basso)\.?$/iu.test(label) && [labels[i - 1], labels[i + 1]].some((other) => /trombon|posaune/iu.test(other ?? ''))) return [];
		const voices = voicesOfName(label, config);
		return PLURAL.test(label) ? voices.map((voice) => (voice.numbers.join() === '1' ? { ...voice, numbers: [1, 2] } : voice)) : voices;
	});
	// "Piano (Conductor Score)": the piano plays, the score doesn't.
	const isScore = new Set(config.instruments.filter((instrument) => instrument.family === 'partitur').map((instrument) => instrument.name));
	const playing = read.filter((voice) => !isScore.has(voice.instrument));
	return { kind: names.kind, voices: sensibleNumbers(merge(withoutGeneralSaxophone(withoutLoneSingers(playing))), 'page', config) };
}

export const writeVoices = (voices: ScoredVoice[]) => voices.map(voiceText).join('; ');

/**
 * The score's Besetzung completed from the one the parts spell: numbers the score doesn't print
 * ("Flutes" with parts for Flöte 1 and 2), and instruments there is a part for but the score
 * leaves out or wasn't read for. A part named generally ("Percussion", "Schlagwerk") adds nothing
 * to a score that says what the percussion plays, nor does one that only stands in for another.
 */
export function completeFromParts(read: ScoredVoice[], fromParts: string, config: OrchestraConfig): ScoredVoice[] {
	const parts = readInstrumentation(fromParts, config);
	const score = withoutGeneralSaxophone(read, parts);
	if (!score.length) return sensibleNumbers(parts, 'files', config);
	const byName = new Map(config.instruments.map((instrument) => [instrument.name, instrument]));
	const holds = (instrument: string) => byName.get(instrument)?.holds ?? [];
	const inScore = new Set(score.flatMap((voice) => [voice.instrument, ...(voice.holds ?? [])]));
	const generic = [...inScore].filter((instrument) => holds(instrument).length);
	// "Percussion: Snare Drum" says what it plays: a part for the timpani is one more.
	const spelled = new Set(score.filter((voice) => voice.holds?.length).map((voice) => voice.instrument));
	const known = (instrument: string) =>
		inScore.has(instrument) ||
		// "Triangel" beside the score's "Percussion", and the other way round.
		generic.some((name) => (!spelled.has(name) && holds(name).includes(instrument)) || holds(name).some((held) => holds(instrument).includes(held))) ||
		holds(instrument).some((held) => inScore.has(held));

	const extra = parts.filter((voice) => !known(voice.instrument) || (voice.solo && !score.some((each) => each.solo && each.instrument === voice.instrument)));
	const completed = score.flatMap((voice): ScoredVoice[] => {
		if (voice.solo || voice.holds?.length) return [voice];
		const numbers = numbersOf(parts, voice.instrument);
		const own = numbersOf(score, voice.instrument);
		// A violin 3 that reads the violas' voice is no third violin of its own.
		const missing = numbers.filter((number) => !own.includes(number) && !score.some((each) => each.subs?.some((sub) => sub.instrument === voice.instrument && sub.numbers.includes(number))));
		// One file "Horn I" doesn't say that a section named without numbers has several voices.
		if (!missing.length || (!own.length && numbers.join() === '1')) return [voice];
		return [voice, { instrument: voice.instrument, numbers: missing, ...(voice.key ? { key: voice.key } : {}) }];
	});
	return sensibleNumbers(merge(putInOrder(completed, extra, config)), 'files', config);
}
