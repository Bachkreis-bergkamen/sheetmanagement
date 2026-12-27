import type { OrchestraConfig } from '#lib/config/index.ts';
import { instrumentationFromParts, readInstrumentation, voiceText, type ScoredVoice } from './instrumentation.ts';
import { matchParts, playsOwnVoice } from './my-parts.ts';
import type { Part } from './types.ts';

/**
 * The "Stimmen" board for librarians: the Besetzung as one row per part a player reads from
 * (Partitur, Flöte 1, Flöte 2, …), each with the files that fill it. A file belongs to a row
 * only by its name, as everywhere else: putting a file on a row gives it that row's
 * convention name in Drive. Files no row takes wait in the tray, to be put on one by hand.
 */

export interface BoardFile {
	id: string;
	fileName: string;
	label: string;
	status: Part['status'];
	mimeType: string;
	/** Straightened by the app: its original can be brought back (#455). */
	straightened?: boolean;
}

export interface BoardSlot {
	/** The part as the Besetzung and the file names say it: "Flöte 2", "Solo Geige", "Partitur". */
	text: string;
	kind: 'partitur' | 'solo' | 'voice';
	/** Written for this row: "Flöte 2", or "Flöte 1 & 2" for both rows of the flutes. */
	files: BoardFile[];
	/** Shared parts it may be played from ("C-Stimmen"), when it has none of its own. */
	shared: BoardFile[];
	/** Parts that stand in for it, also beside its own: "Violine 3 für Bratsche" (#457). */
	standIns: BoardFile[];
}

export interface Board {
	slots: BoardSlot[];
	/** Files no row takes: a name the app can't read, or an instrument the Besetzung doesn't list. */
	loose: (BoardFile & { reason: 'unread' | 'unlisted'; voices?: string })[];
	/** No Besetzung in the sheet: the rows come from the files there are. */
	fromFiles: boolean;
}

const PARTITUR = 'Partitur';

const fileOf = ({ id, fileName, label, status, mimeType, straightened }: Part): BoardFile => ({ id, fileName, label, status, mimeType, ...(straightened ? { straightened } : {}) });

/** One row per number: "Flöte 1 & 2" → Flöte 1, Flöte 2. A generic part naming instruments stays one row. */
export function slotVoices(voices: ScoredVoice[]): ScoredVoice[] {
	return voices.flatMap((voice) =>
		voice.holds?.length || voice.numbers.length < 2 ? [voice] : voice.numbers.map((number) => ({ ...voice, numbers: [number] }))
	);
}

/** The board for the files directly in a piece folder; movements in subfolders keep their own names. */
export function partBoard(parts: Part[], instrumentation: string | undefined, config: OrchestraConfig): Board {
	const top = parts.filter((part) => part.section === '' && part.kind !== 'audio');
	const listed = readInstrumentation(instrumentation, config);
	const fromFiles = !listed.length;
	const voices = slotVoices(fromFiles ? readInstrumentation(instrumentationFromParts(top, config), config) : listed);
	const used = new Set<string>();

	const score = top.filter((part) => part.kind === 'partitur');
	for (const part of score) used.add(part.id);
	const slots: BoardSlot[] = [{ text: PARTITUR, kind: 'partitur', files: score.map(fileOf), shared: [], standIns: [] }];

	for (const voice of voices) {
		const text = voiceText(voice);
		if (voice.solo) {
			const own = top.filter((part) => part.kind === 'solo' && part.instruments.includes(voice.instrument));
			for (const part of own) used.add(part.id);
			slots.push({ text, kind: 'solo', files: own.map(fileOf), shared: [], standIns: [] });
			continue;
		}
		const match = matchParts(
			top.filter((part) => part.kind !== 'partitur'),
			{ instrument: voice.instrument, numbers: voice.numbers },
			config
		);
		// A soloist's part answers the soloist's row, not the section's.
		const own = match.own.filter((part) => part.kind !== 'solo' && playsOwnVoice(part, voice));
		const standIns = top.filter(
			(part) =>
				!own.includes(part) &&
				part.replaces?.some((other) => other.instrument === voice.instrument && (!other.numbers.length || !voice.numbers.length || other.numbers.some((n) => voice.numbers.includes(n))))
		);
		for (const part of [...own, ...standIns]) used.add(part.id);
		slots.push({ text, kind: 'voice', files: own.map(fileOf), shared: own.length ? [] : match.shared.map(fileOf), standIns: standIns.map((part) => ({ ...fileOf(part), label: [part.label, ...part.notes].join(', ') })) });
	}

	// Shared parts ("C-Stimmen") played from instead of an own part aren't loose either.
	for (const slot of slots) for (const file of slot.shared) used.add(file.id);
	const loose = top
		.filter((part) => !used.has(part.id))
		.map((part) => ({
			...fileOf(part),
			reason: part.kind === 'sonstiges' || (!part.voices.length && !part.flex) ? ('unread' as const) : ('unlisted' as const),
			...((part.voices.length || part.flex) && part.kind !== 'sonstiges' ? { voices: instrumentationFromParts([part], config) } : {})
		}));
	return { slots, loose, fromFiles };
}
