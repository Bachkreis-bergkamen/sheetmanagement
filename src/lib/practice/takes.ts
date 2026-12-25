import { cleanText } from '#lib/album/album.ts';

/**
 * Practice recordings from the section (#666): a member plays a passage of their part, and those
 * with the same part play along. The recording itself is made in take-recorder.svelte.ts.
 */

/** A passage, not the whole piece: the longest recording, in seconds. */
export const TAKE_MAX_SECONDS = 180;
/** Three minutes at the recorder's bit rate are about 2 MB; twice that leaves room for browsers that ignore it. */
export const TAKE_MAX_BYTES = 5_000_000;
export const TAKE_BITS_PER_SECOND = 96_000;
export const TAKE_LABEL_MAX = 60;
/** What one member can have in one part, and in all. */
export const TAKES_PER_PART = 5;
export const TAKES_PER_MEMBER = 60;

export interface Take {
	id: string;
	/** The part's file in the archive. */
	file: string;
	email: string;
	/** The passage in the player's words: "Takt 40 bis 56, langsam". */
	label: string;
	type: string;
	bytes: number;
	seconds: number;
	createdAt: string;
}

/** What a page gets of it: the player's name, never their address. */
export interface ShownTake {
	id: string;
	label: string;
	seconds: number;
	/** The day it was made, "2026-12-25". */
	day: string;
	by: string;
	mine: boolean;
	/** Whether this person may delete it. */
	removable: boolean;
}

export const takeUrl = (id: string) => `/api/ueben/einspielungen/${encodeURIComponent(id)}`;

/** The passage's name as kept; null when it's empty or too long. */
export const takeLabel = (value: unknown): string | null => (typeof value === 'string' ? cleanText(value.replace(/\s+/g, ' '), TAKE_LABEL_MAX) : null);

/** Whole seconds of a recording; null for nothing, or more than a recording may have (and a little, for a late stop). */
export function takeSeconds(value: unknown): number | null {
	const seconds = Math.round(Number(value));
	return Number.isFinite(seconds) && seconds >= 1 && seconds <= TAKE_MAX_SECONDS + 2 ? seconds : null;
}

/** What a recorder's file is, by its first bytes, not by what the browser called it. */
export function audioType(bytes: Uint8Array): string | null {
	const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
	if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'audio/webm';
	if (text(4, 8) === 'ftyp') return 'audio/mp4';
	if (text(0, 4) === 'OggS') return 'audio/ogg';
	if (text(0, 4) === 'RIFF' && text(8, 12) === 'WAVE') return 'audio/wav';
	return null;
}

/** "bytes=0-1" as the first and last byte to send; null for none or one that can't be read, 'outside' past the end. */
export function byteRange(header: string | null, size: number): { from: number; to: number } | 'outside' | null {
	const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
	if (!match || (!match[1] && !match[2])) return null;
	// "-500": the last 500 bytes.
	const from = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
	const to = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	return from >= size || to < from ? 'outside' : { from, to };
}
