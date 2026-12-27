import type { SectionKind } from './sections.ts';
import type { InstrumentFamily } from '#lib/config/index.ts';
import type { FlexVoice, ReplacedVoice, Voice } from './part-name.ts';

export type PartStatus = 'ok' | 'missing' | 'empty' | 'incomplete';

export type PartKind =
	/** The conductor's score. */
	| 'partitur'
	/** A featured solo part ("@" prefix or "Solo"). */
	| 'solo'
	/** One part for one instrument. */
	| 'stimme'
	/** Several instruments or voices in one file, e.g. "Pauke & Schlagwerk", "Horn I & II". */
	| 'sammelstimme'
	| 'audio'
	/** Anything without a recognised instrument. */
	| 'sonstiges';

export interface Part {
	id: string;
	fileName: string;
	/** Display name in the orchestra's convention, e.g. "Klarinette I & II in B". */
	label: string;
	kind: PartKind;
	/** Family of the first instrument, for grouping. */
	family?: InstrumentFamily;
	/** Canonical names of the instruments in this file. */
	instruments: string[];
	/** The instruments with their part numbers, for finding a member's part. */
	voices: Voice[];
	/** The numbered voice of a flexible arrangement: "Stimme 3 in Es". */
	flex?: FlexVoice;
	notes: string[];
	/** The voices it stands in for, for some bars or the whole piece (#457). */
	replaces?: ReplacedVoice[];
	/** Not needed to play the piece: "ad lib." (#457). */
	optional?: boolean;
	status: PartStatus;
	mimeType: string;
	subfolder?: string;
	/** When the file was put in Drive (its createdTime), for what's new in the archive. */
	addedAt?: string;
	/** Straightened by the app, with the original kept in Drive (#455). */
	straightened?: boolean;
	/** Key of the section it belongs to (see PieceDetail.sections). */
	section: string;
	/** For sorting within a piece. */
	order: number;
}

/**
 * A set of parts within one piece folder: what is played, a movement, the complete
 * work. Most pieces have one section; the piece page shows tabs when there are more.
 */
export interface Section {
	/** "" for the files directly in the piece folder, else the subfolder's id. */
	key: string;
	/** "2. Satz", "Komplett", or empty for a piece with only one section. */
	label: string;
	kind: SectionKind;
	/** The movement it holds, for a folder per movement ("2. Satz" → 2). */
	movement?: number;
	/** The Drive folder to open for this section. */
	folderId: string;
	partCount: number;
}

/** 'none': a piece known only from the sheet, without sheet music in Drive. */
export type PieceStatus = 'ok' | 'missing' | 'incomplete' | 'empty' | 'none';

/** Voices of a Besetzung with a part to play from, out of all it needs. */
export interface VoiceCount {
	there: number;
	total: number;
}

export interface PieceSummary {
	id: string;
	title: string;
	composer?: string;
	catalogue?: string;
	category?: string;
	/** Current programmes it's in, e.g. ["A-Orchester", "Ehemaligenorchester"]. */
	programs: string[];
	partCount: number;
	status: PieceStatus;
	/** Parts in the archive but no conductor's score ("Partitur fehlt"). */
	noScore?: boolean;
	/** How many voices of the Besetzung are there, while some aren't; absent when nobody can tell. */
	voices?: VoiceCount;
	/** Lower-case text without accents, for instant search on the client. */
	search: string;
}

export interface PieceDetail extends PieceSummary {
	folderName: string;
	parts: Part[];
	/** In display order; the first is what is played and opens first. */
	sections: Section[];
	/** Programmes linking only some of its folders ("1. Satz", "4. Satz"; #361): those folders' ids. */
	programLinks?: Record<string, string[]>;
}
