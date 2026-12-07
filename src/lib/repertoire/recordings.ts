import { cleanLink, startSeconds, youtubeId } from '#lib/links.ts';
import { formatDuration } from './duration.ts';

/**
 * A piece's Hörbeispiele: a symphony has one video per movement, a suite one per section, and a
 * piece may be worth hearing in two versions (the original, the band arrangement). "Hörbeispiel"
 * holds them one per line, each a link with an optional name before it and an optional length
 * after it:
 *
 *     1. Satz https://www.youtube.com/watch?v=… 7:30
 *     2. Satz: https://youtu.be/…
 *
 * A single link without a name, as most rows have it, is one recording. The links are cleaned
 * like any recording link (cleanLink); a start time stays, so one video can serve each movement.
 * The length is kept in the cell, so showing it asks YouTube nothing; the editor fills it in.
 */

export interface Recording {
	/** "1. Satz", "Original"; undefined when the line is only a link. */
	label?: string;
	url: string;
	/** The YouTube video id, when it is one: then it plays in the page. */
	youtube?: string;
	/** Seconds into the video, from its "t=". */
	start?: number;
	/** How long it lasts, from the "7:30" after the link. */
	seconds?: number;
	/** Words after the link (and its length) on the last link of a line: "(Bernstein, live)". Kept when saving. */
	note?: string;
}

/**
 * The link without what ends the sentence around it: "…watch?v=abc," or "(see https://…)".
 * A closing bracket stays when the link opened it, as in Wikipedia's "…_(Beethoven)".
 */
function trimLink(link: string): string {
	for (;;) {
		const last = link.at(-1);
		// A quote closing around the link ('https://…'); one inside it stays: "…/Children's_Corner".
		if (last && ",.;:'”’".includes(last)) link = link.slice(0, -1);
		else if (last === ')' && count(link, '(') < count(link, ')')) link = link.slice(0, -1);
		else if (last === ']' && count(link, '[') < count(link, ']')) link = link.slice(0, -1);
		else return link;
	}
}
const count = (text: string, char: string) => text.split(char).length - 1;

/** "7:30", "1:02:00", also in brackets: a length, not a name. */
const LENGTH = /^\s*[(\[]?(\d{1,2}(?::\d{2}){1,2})[)\]]?(?=$|[\s,;])/;

function clockSeconds(text: string): number | undefined {
	const parts = text.split(':').map(Number);
	if (parts.slice(1).some((part) => part >= 60)) return undefined;
	const seconds = parts.reduce((sum, part) => sum * 60 + part, 0);
	return seconds > 0 ? seconds : undefined;
}

/** Every link in the text with the words before it as its name and a length after it; lines without a link are left out. */
export function parseRecordings(text: string | undefined): Recording[] {
	const recordings: Recording[] = [];
	for (const line of (text ?? '').split(/\r?\n/)) {
		let rest = line;
		let previous: Recording | undefined;
		const lengthOf = (recording: Recording | undefined, text: string) => {
			const found = LENGTH.exec(text);
			const seconds = found && clockSeconds(found[1]);
			if (!recording || !found || !seconds) return text;
			recording.seconds = seconds;
			return text.slice(found[0].length);
		};
		for (const match of line.matchAll(/https?:\/\/[^\s<>"]+/g)) {
			// "…watch?v=abc, https://…": a comma or full stop after a link separates, it isn't part of it.
			const link = trimLink(match[0]);
			const at = rest.indexOf(link);
			// "https://… 7:30, Allegro https://…": the length belongs to the link before.
			const before = lengthOf(previous, rest.slice(0, at));
			rest = rest.slice(at + link.length);
			const url = cleanLink(link);
			if (!url) continue;
			const label = before.replace(/^[\s;,]+|[\s;,:=|–—'"„“-]+$/g, '').trim() || undefined;
			previous = { label, ...video(url), url };
			recordings.push(previous);
		}
		const note = lengthOf(previous, rest.replace(/^['"“”]+/, '')).replace(/^[\s,;]+/, '').trim();
		if (previous && note) previous.note = note;
	}
	return recordings;
}

function video(url: string): Pick<Recording, 'youtube' | 'start'> {
	const youtube = youtubeId(url);
	if (!youtube) return {};
	const start = startSeconds(new URL(url).searchParams.get('t'));
	return start ? { youtube, start } : { youtube };
}

/** The recordings as the sheet keeps them: "Name https://… 7:30" one per line, the links cleaned. */
export const recordingsText = (recordings: Recording[]) =>
	recordings.map(recordingLine).join('\n');

const recordingLine = (r: Recording) => [r.label, r.url, r.seconds && formatDuration(r.seconds), r.note].filter(Boolean).join(' ');

/**
 * The lengths still missing written into the text, each line otherwise as it was: lines without a
 * link and the words around the links stay. withLengths says how long each one is.
 */
export function fillRecordingLengths(text: string, videoSeconds: Map<string, number>): string {
	const filled = withLengths(parseRecordings(text), videoSeconds);
	let index = 0;
	return text
		.split(/\r?\n/)
		.map((line) => {
			const found = parseRecordings(line);
			if (!found.length) return line;
			const mine = filled.slice(index, (index += found.length));
			return mine.every((r, i) => r.seconds === found[i].seconds) ? line : mine.map(recordingLine).join(', ');
		})
		.join('\n');
}

/**
 * The editor's text cleaned for saving: each line's link cleaned, its name and length kept.
 * Undefined when a line holds no web link, so the form can say so instead of dropping it silently.
 */
export function tidyRecordings(text: string): string | undefined {
	const lines = text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
	const recordings: Recording[] = [];
	for (const line of lines) {
		const found = parseRecordings(line);
		if (!found.length) return undefined;
		recordings.push(...found);
	}
	return recordingsText(recordings);
}

/** "1. Satz", or "Hörbeispiel 2" for a link without a name; the only one needs no number. */
export const recordingName = (recordings: Recording[], index: number, word: string) =>
	recordings[index]?.label ?? (recordings.length > 1 ? `${word} ${index + 1}` : word);

/** All of them together, when each has its length; undefined while one is missing. */
export function recordingsTotal(recordings: Recording[]): number | undefined {
	if (!recordings.length || recordings.some((r) => !r.seconds)) return undefined;
	return recordings.reduce((sum, r) => sum + (r.seconds ?? 0), 0);
}

/**
 * The lengths still missing, from the videos' lengths: a video of its own lasts as long as it
 * is; movements in one long video, each with its start time, last until the next one starts
 * (the last until the video ends). Lengths already written stay.
 */
export function withLengths(recordings: Recording[], videoSeconds: Map<string, number>): Recording[] {
	return recordings.map((recording) => {
		if (recording.seconds || !recording.youtube) return recording;
		const length = videoSeconds.get(recording.youtube);
		if (!length) return recording;
		const start = recording.start ?? 0;
		const next = recordings
			.filter((other) => other.youtube === recording.youtube && (other.start ?? 0) > start)
			.reduce((soonest, other) => Math.min(soonest, other.start ?? 0), length);
		return next > start ? { ...recording, seconds: next - start } : recording;
	});
}
