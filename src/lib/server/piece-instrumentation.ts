import * as t from '#lib/i18n/texts.ts';
import { readInstrumentation, unreadEntries, writeInstrumentation } from '#lib/music/instrumentation.ts';
import { findPieceRow } from '#lib/repertoire/piece-edit.ts';
import { requireRight } from './auth/index.ts';
import { getLibrary } from './library.ts';
import { FolderError } from './piece-folder.ts';
import { getMusicConfig } from './repertoire.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from './sheet-writes.ts';

/**
 * Adds voices to a piece's Besetzung from the Stimmen board: a file for an instrument the
 * Besetzung doesn't list ("Englischhorn") is mostly a Besetzung written too short. Entries the
 * app can't read stay as written, as when the Besetzung is edited on "Bearbeiten". Returns the new Besetzung.
 */
export async function addToInstrumentation(locals: App.Locals, pieceId: string, voices: string): Promise<string> {
	requireRight(locals, 'stuecke.bearbeiten');
	const piece = (await getLibrary()).piecesById.get(pieceId);
	if (!piece) throw new FolderError(404, t.messages.noPiece);
	if (!piece.sheet) throw new FolderError(409, t.pieceFolder.notInSheet);
	const music = await getMusicConfig();
	const added = readInstrumentation(voices.slice(0, 200), music);
	if (!added.length) throw new FolderError(400, t.pieceFolder.unknownPart(voices));
	try {
		const table = await readTab('pieces');
		const row = findPieceRow(table, piece.sheet);
		if (!row) throw new FolderError(409, t.pieceFolder.notInSheet);
		const text = row.values.instrumentation;
		const next = writeInstrumentation([...readInstrumentation(text, music), ...added], unreadEntries(text, music));
		if (next !== text) await updateRecord('pieces', table, row.row, { instrumentation: next });
		await refreshAfterWrite();
		return next;
	} catch (cause) {
		if (cause instanceof SheetLayoutError) throw new FolderError(409, cause.message);
		throw cause;
	}
}
