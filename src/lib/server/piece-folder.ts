import { config } from '#lib/config/index.ts';
import * as t from '#lib/i18n/texts.ts';
import { buildCatalog } from '#lib/music/catalog.ts';
import { fileWords } from '#lib/music/instrument-label.ts';
import { placeholderName } from '#lib/music/naming.ts';
import { partBoard, type Board } from '#lib/music/part-board.ts';
import { pieceFolderName } from '#lib/music/piece-name.ts';
import { withoutStatusWord } from '#lib/music/status-word.ts';
import { findPieceRow } from '#lib/repertoire/piece-edit.ts';
import { readState, writeState } from './app-state.ts';
import { getArchiveIndex, putInArchiveIndex } from './archive-index.ts';
import { requireRight } from './auth/index.ts';
import { canConnectDrive, driveAccount, driveAccountClient } from './drive-account.ts';
import type { IndexedFile, IndexedPiece } from './drive-index.ts';
import { GoogleApiError, type GoogleClient } from './google/client.ts';
import { createFolder, createGoogleDoc, downloadRevision, isFolderLike, keepRevision, listChildren, liveFile, moveFile, ORIGINAL, originalRevision, renameFile, sendUpload, startUpload, trashFile } from './google/drive.ts';
import { getLibrary, type LibraryPiece } from './library.ts';
import { checkUploadNames, partOfName, slotName } from './naming.ts';
import { getMusicConfig } from './repertoire.ts';
import { driveWriteEnabled, getGoogle, requireSetting } from './services.ts';
import { readTab, refreshAfterWrite, SheetLayoutError, updateRecord } from './sheet-writes.ts';

/**
 * New sheet music from the app (#193), for "archiv.bearbeiten": the piece folder with the
 * convention's name in the archive, PDFs uploaded from the browser straight to Drive with
 * convention names, and "- FEHLT" placeholders for parts still missing. Needs DRIVE_WRITE.
 */

const RIGHT = 'archiv.bearbeiten';
const PDF = 'application/pdf';
/** Drive takes far more; a scanned part is a few MB, a whole score rarely 100. */
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const GOOGLE_DOC = 'application/vnd.google-apps.document';

export class FolderError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

/** What the piece page offers: a folder to create, or uploads into the one there is. */
export async function folderTools(locals: App.Locals, piece: LibraryPiece) {
	if (!locals.access.rights.has(RIGHT) || !driveWriteEnabled()) return null;
	if (!piece.detail) return piece.sheet ? { mode: 'create' as const, name: pieceFolderName(piece, config.naming) } : null;
	// Without a connected account only files already there can be replaced (see drive-account.ts).
	const account = canConnectDrive() ? await driveAccount() : null;
	return { mode: 'upload' as const, maxBytes: MAX_UPLOAD_BYTES, owner: account?.email, needsAccount: canConnectDrive() && !account };
}

async function pieceFor(locals: App.Locals, id: string): Promise<LibraryPiece> {
	requireRight(locals, RIGHT);
	if (!driveWriteEnabled()) throw new FolderError(409, t.pieceFolder.noDriveWrite);
	const piece = (await getLibrary()).piecesById.get(id);
	if (!piece) throw new FolderError(404, t.messages.noPiece);
	return piece;
}

/**
 * Creates the piece's folder in the archive and writes its id into the piece's row, so the
 * sheet row and the folder are one piece from now on. Returns the piece's new id (the folder's).
 */
export async function createPieceFolder(locals: App.Locals, pieceId: string, wanted: string): Promise<string> {
	const piece = await pieceFor(locals, pieceId);
	if (piece.detail) throw new FolderError(409, t.pieceFolder.exists);
	if (!piece.sheet) throw new FolderError(409, t.pieceFolder.notInSheet);
	const name = wanted.replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
	if (!name) throw new FolderError(400, t.pieceFolder.nameMissing);

	const { client } = getGoogle();

	// The row names a folder the cached archive doesn't have: just made and not read in yet,
	// or deleted in Drive since. One still there is taken again instead of made twice.
	const linked = piece.sheet.driveFolderId ? await liveFile(client, piece.sheet.driveFolderId) : undefined;
	if (linked) {
		await getArchiveIndex({ force: true }).catch((cause) => console.error('Refreshing the archive failed:', cause));
		await refreshAfterWrite();
		return linked.id;
	}

	// The cached archive hears of a folder deleted in Drive only with its next refresh: a name
	// is taken only by a folder that is still there.
	const index = (await getArchiveIndex()).value;
	const sameName = index.pieces.filter((other) => other.name.trim().toLowerCase() === name.toLowerCase());
	for (const other of sameName) if (await liveFile(client, other.folderId)) throw new FolderError(409, t.pieceFolder.nameTaken(name));
	let table;
	try {
		table = await readTab('pieces');
	} catch (cause) {
		if (cause instanceof SheetLayoutError) throw new FolderError(409, cause.message);
		throw cause;
	}
	const row = findPieceRow(table, piece.sheet);
	if (!row) throw new FolderError(409, t.pieceFolder.notInSheet);

	const folder = await createFolder(client, name, requireSetting('DRIVE_ARCHIVE_FOLDER_ID'));
	await updateRecord('pieces', table, row.row, { driveFolderId: folder.id });
	// Into the cached archive at once, so the empty folder shows; where nothing could be patched
	// (or a deleted folder of the same name is still in it) the archive is read again.
	const patched = await putInArchiveIndex({ folderId: folder.id, name: folder.name, files: [] }).catch((cause) => {
		console.error('Updating the cached archive failed:', cause);
		return false;
	});
	if (!patched || sameName.length) await getArchiveIndex({ force: true }).catch((cause) => console.error('Refreshing the archive failed:', cause));
	await refreshAfterWrite();
	return folder.id;
}

/** The convention name for each file the admin dropped on the page, where the parser is sure. */
export async function suggestNames(locals: App.Locals, pieceId: string, names: string[]) {
	const piece = await pieceFor(locals, pieceId);
	if (!piece.detail) throw new FolderError(409, t.pieceFolder.noFolder);
	const { shortTitle, checks } = checkUploadNames(piece.detail, names);
	return {
		shortTitle,
		files: checks.map((check) => ({
			name: check.name,
			suggested: check.state === 'ok' ? check.name : check.suggested,
			label: check.label,
			// The row of the Stimmen board it goes on; empty when a person has to say.
			part: check.state === 'ok' || check.state === 'rename' ? partOfName(check.suggested ?? check.name, shortTitle) : ''
		}))
	};
}

/** A file name the convention allows: a PDF, no folders, not empty. */
function uploadName(name: string): string | undefined {
	const clean = name.replace(/[\\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
	if (!clean || clean === '.pdf') return undefined;
	return /\.pdf$/i.test(clean) ? clean.replace(/\.pdf$/i, '.pdf') : `${clean}.pdf`;
}

/**
 * Opens an upload into the piece folder. A file of the same name there is replaced (a new
 * revision in Drive) instead of getting a second one next to it. With `revise`, it becomes a
 * new revision of that very file, whatever its name (a straightened scan, #455): Drive then
 * keeps the original for good. With `restore` it is that original coming back.
 */
export async function beginUpload(
	locals: App.Locals,
	pieceId: string,
	file: { name: string; size: number; part?: string; replace?: string[]; revise?: string; restore?: boolean },
	origin: string
) {
	const piece = await pieceFor(locals, pieceId);
	if (!piece.detail) throw new FolderError(409, t.pieceFolder.noFolder);
	// Dropped on a row of the board (or made there by splitting or merging): that part's name.
	// No part (a name the app couldn't read): named from the file's own name, as without the board.
	const revised = file.revise ? piece.detail.parts.find((part) => part.section === '' && part.mimeType === PDF && part.id === file.revise) : undefined;
	if (file.revise && !revised) throw new FolderError(404, t.messages.noFile);
	const name = revised?.fileName ?? (file.part ? partName(piece, file.part) : uploadName(file.name));
	if (!name) throw new FolderError(400, t.pieceFolder.nameMissing);
	if (!(file.size > 0) || file.size > MAX_UPLOAD_BYTES) throw new FolderError(400, t.pieceFolder.tooLarge);
	const same = revised ?? piece.detail.parts.find((part) => part.section === '' && part.mimeType === PDF && part.fileName.toLowerCase() === name.toLowerCase());
	// On the board a row's file is replaced only when asked ("Ersetzen", or the originals of a split or merge).
	if (!revised && same && file.part && !file.replace?.includes(same.id)) throw new FolderError(409, t.pieceFolder.board.taken(file.part, same.fileName));
	// A new file belongs to whoever uploads it, and the service account has no storage: the
	// connected account (the archive's owner) uploads it. Replacing keeps the file's owner.
	const client = (!same && (await driveAccountClient())) || getGoogle().client;
	// Straightened a second time, the original is still the scan from before the first.
	const original = revised && !file.restore ? ((await originalRevision(client, revised.id)) ?? (await keepRevision(client, revised.id))) : undefined;
	const url = await startUpload(client, { name, mimeType: PDF, size: file.size, folderId: piece.detail.id, replaceId: same?.id, original }, origin);
	// Which file it replaces: splitting or merging must not bin the file that now holds the result.
	return { url, name, replaces: !!same, replacedId: same?.id };
}

/**
 * Whether a part can be added to the piece from outside the board: it has a folder with files
 * directly in it. One kept as a folder per movement would show only the new file from then on.
 */
export const takesParts = (piece: LibraryPiece) => driveWriteEnabled() && !!piece.detail?.parts.some((part) => part.section === '');

/** The convention's file name for a part ("Horn II"); undefined when the words name none. */
export const partFileName = (piece: LibraryPiece, part: string) => (piece.detail ? slotName(piece.detail, part) : undefined);

/**
 * A part a member uploaded and someone who looks after the archive confirmed (offers.ts, which
 * checks the right): its PDF goes into the piece folder under the convention's name. A file there
 * marked as empty or incomplete for the very same part becomes this one (its old content stays
 * in Drive's history); a "- FEHLT" placeholder goes into the bin.
 */
export async function addPartFile(piece: LibraryPiece, part: string, content: Blob, origin: string): Promise<string> {
	if (!piece.detail || !takesParts(piece)) throw new FolderError(409, t.pieceFolder.noFolder);
	const name = partName(piece, part);
	const pdfs = piece.detail.parts.filter((each) => each.section === '' && each.mimeType === PDF);
	const named = (file: string) => file.toLowerCase() === name.toLowerCase();
	const there = pdfs.find((each) => named(each.fileName));
	if (there) throw new FolderError(409, t.offers.taken(there.fileName));
	const gap = pdfs.find((each) => each.status !== 'ok' && named(withoutStatusWord(each.fileName, each.status, config.naming)));
	const client = (!gap && (await driveAccountClient())) || getGoogle().client;
	const session = await startUpload(client, { name, mimeType: PDF, size: content.size, folderId: piece.detail.id, replaceId: gap?.id }, origin);
	await sendUpload(client, session, content);
	// It's in Drive: a refresh that fails now must not make it look as if it weren't.
	await refreshPieceFolder(piece).catch((cause) => console.error('Reading the piece folder again failed:', cause));
	return name;
}

/** The scan as it was before the app straightened it, to stream on; the browser uploads it again with `restore`. */
export async function originalScan(locals: App.Locals, pieceId: string, fileId: string): Promise<Response> {
	const file = ownFile(await pieceFor(locals, pieceId), fileId);
	const { client } = getGoogle();
	const revision = await originalRevision(client, file.id);
	if (!revision) throw new FolderError(404, t.scanFix.noOriginal);
	return downloadRevision(client, file.id, revision);
}

/**
 * After uploads or a new placeholder: reads the folder again (one request) and puts it into
 * the cached archive. A "- FEHLT" placeholder whose part has just been uploaded goes into the bin.
 * Returns the folder as it is now.
 */
async function refreshPieceFolder(piece: LibraryPiece): Promise<IndexedPiece | undefined> {
	if (!piece.detail) return;
	const index = (await getArchiveIndex()).value;
	const indexed = index.pieces.find((other) => other.folderId === piece.detail!.id);
	if (!indexed) return (await getArchiveIndex({ force: true })).value.pieces.find((other) => other.folderId === piece.detail!.id);
	const { client } = getGoogle();
	const entries = (await listChildren(client, [indexed.folderId])).filter((entry) => !isFolderLike(entry));
	const { separator, status } = config.naming;
	const pdfs = new Set(entries.filter((entry) => entry.mimeType === PDF).map((entry) => entry.name.replace(/\.pdf$/i, '').toLowerCase()));
	const filled = entries.filter(
		(entry) => entry.mimeType === GOOGLE_DOC && entry.name.endsWith(separator + status.missing) && pdfs.has(entry.name.slice(0, -(separator + status.missing).length).toLowerCase())
	);
	await Promise.all(filled.map((entry) => binFile(entry.id, indexed.folderId).catch((cause) => console.error('Moving a filled placeholder to the bin failed:', cause))));
	const gone = new Set(filled.map((entry) => entry.id));
	const files: IndexedFile[] = entries
		.filter((entry) => !gone.has(entry.id))
		.map((entry) => ({ id: entry.id, name: entry.name, mimeType: entry.mimeType, modifiedTime: entry.modifiedTime, ...(entry.createdTime ? { createdTime: entry.createdTime } : {}), size: entry.size ? Number(entry.size) : undefined, ...(entry.appProperties?.[ORIGINAL] ? { straightened: true as const } : {}) }));
	const now = { ...indexed, files: [...files, ...indexed.files.filter((file) => file.subfolder)] };
	await putInArchiveIndex(now).catch((cause) => console.error('Updating the cached archive failed:', cause));
	return now;
}

/**
 * The Stimmen board as Drive has it right after a change. The cached archive is patched too,
 * but another Worker instance keeps its own copy in memory for a while, so the page read again
 * after the change may still show the old files: the board shows this one instead.
 */
export async function liveBoard(locals: App.Locals, pieceId: string, instrumentation?: string): Promise<Board | null> {
	const folder = await refreshPieceFolder(await pieceFor(locals, pieceId));
	if (!folder) return null;
	const music = await getMusicConfig();
	const [detail] = buildCatalog({ version: 3, archiveFolderId: '', builtAt: '', requestCount: 0, pieces: [folder], programs: [], categoryFiles: [] }, config).pieces;
	const piece = (await getLibrary()).piecesById.get(pieceId);
	return detail ? partBoard(detail.parts, instrumentation ?? piece?.sheet?.instrumentation, music) : null;
}

/** "Stimme fehlt": the convention's placeholder, a Google Doc "<Kurztitel> - <Stimme> - FEHLT". */
export async function addPlaceholder(locals: App.Locals, pieceId: string, part: string): Promise<string> {
	const piece = await pieceFor(locals, pieceId);
	if (!piece.detail) throw new FolderError(409, t.pieceFolder.noFolder);
	const files = piece.detail.parts.filter((p) => p.section === '').map(({ id, fileName, mimeType }) => ({ id, name: fileName, mimeType }));
	// The form names the part as the app shows it; the file uses the convention's words.
	const name = placeholderName(files, piece.detail.title, fileWords(part), config.naming, piece.detail);
	const there = piece.detail.parts.some((p) => p.status === 'missing' && p.label === part);
	if (there || files.some((file) => file.name.toLowerCase() === name.toLowerCase())) throw new FolderError(409, t.pieceFolder.placeholderExists(name));
	await createGoogleDoc(getGoogle().client, name, piece.detail.id);
	await refreshPieceFolder(piece);
	return name;
}

/** What became of a file that was to go: in the bin, in the folder for sorted-out files, or still where it was. */
type Gone = 'binned' | 'aside' | 'kept';

const refused = (cause: unknown) => cause instanceof GoogleApiError && (cause.status === 403 || cause.status === 404);

/**
 * Into the bin as whoever may do it. In a "My Drive" only a file's owner can bin it, and an editor
 * like the service account is refused: the connected account (the archive's owner, #193) bins
 * it. A file the service account owns itself (a "- FEHLT" placeholder it made) it bins itself.
 * One that somebody else once uploaded neither may bin: it is moved out of the piece's folder instead.
 */
async function binFile(fileId: string, folderId: string): Promise<Gone> {
	const owner = await driveAccountClient();
	for (const client of [owner, getGoogle().client]) {
		if (!client) continue;
		try {
			await trashFile(client, fileId);
			return 'binned';
		} catch (cause) {
			if (!refused(cause)) throw cause;
		}
	}
	if (!owner) return 'kept';
	try {
		await moveFile(owner, fileId, folderId, await asideFolder(owner));
		return 'aside';
	} catch (cause) {
		if (!refused(cause)) throw cause;
		console.error('Moving a file out of its piece folder was refused:', cause);
		return 'kept';
	}
}

const ASIDE = 'aside-folder';

/** The connected account's own folder for sorted-out files, outside the archive; made when first needed. */
async function asideFolder(owner: GoogleClient): Promise<string> {
	const known = await readState(ASIDE, (value) => (typeof value === 'string' ? value : ''));
	if (known && (await liveFile(owner, known))) return known;
	const { id } = await createFolder(owner, t.pieceFolder.asideFolder, 'root');
	await writeState(ASIDE, id);
	return id;
}

/** The convention name of a part of the board ("Flöte 2", "Flöte 1 & 2"), or a 400 when the words name none. */
function partName(piece: LibraryPiece, part: string): string {
	const name = slotName(piece.detail!, part.slice(0, 120));
	if (!name) throw new FolderError(400, t.pieceFolder.unknownPart(part));
	return name;
}

/** A file directly in the piece folder, or a 404: nothing else in Drive may be renamed or binned from here. */
function ownFile(piece: LibraryPiece, fileId: string) {
	const file = piece.detail?.parts.find((part) => part.id === fileId && part.section === '');
	if (!file) throw new FolderError(404, t.messages.noFile);
	return file;
}

/**
 * Puts a file of the folder on a row of the board: it gets that part's convention name. When
 * another file already has the name, `then` says what happens to it: "swap" gives it the name
 * of the row the file came from (`from`), "replace" moves it to the bin, and without either
 * nothing changes and the answer says the row is taken. The caller reads the folder again (liveBoard).
 */
export async function assignFile(
	locals: App.Locals,
	pieceId: string,
	move: { fileId: string; part: string; then?: 'swap' | 'replace'; from?: string }
): Promise<{ name: string; taken?: string }> {
	const piece = await pieceFor(locals, pieceId);
	if (!piece.detail) throw new FolderError(409, t.pieceFolder.noFolder);
	const file = ownFile(piece, move.fileId);
	const name = partName(piece, move.part);
	if (name === file.fileName) return { name };
	const other = piece.detail.parts.find((part) => part.section === '' && part.id !== file.id && part.fileName.toLowerCase() === name.toLowerCase());
	const { client } = getGoogle();
	if (other) {
		if (move.then === 'swap' && move.from) {
			const back = partName(piece, move.from);
			// The row the file came from must be free for the other one, or two files would share a name.
			const third = piece.detail.parts.find((part) => part.section === '' && part.id !== file.id && part.id !== other.id && part.fileName.toLowerCase() === back.toLowerCase());
			if (third) return { name, taken: other.fileName };
			await renameFile(client, other.id, back);
			try {
				await renameFile(client, file.id, name);
			} catch (cause) {
				// Half a swap would leave both files under the old name: the other one gets its name back.
				await renameFile(client, other.id, other.fileName).catch(() => {});
				throw cause;
			}
			return { name };
		}
		if (move.then !== 'replace') return { name, taken: other.fileName };
		if ((await binFile(other.id, piece.detail.id)) === 'kept') throw new FolderError(409, t.pieceFolder.kept(other.fileName));
	}
	await renameFile(client, file.id, name);
	return { name };
}

/**
 * Moves files of the folder to the bin, after splitting or merging them; Drive keeps them there for 30 days.
 * Answers with the names of those only set aside, and of those Drive let nobody move. The caller reads the folder again (liveBoard).
 */
export async function binFiles(locals: App.Locals, pieceId: string, fileIds: string[]): Promise<{ aside: string[]; kept: string[] }> {
	const piece = await pieceFor(locals, pieceId);
	const files = fileIds.map((id) => ownFile(piece, id));
	const gone: Gone[] = [];
	// One after the other: two at once would each make the folder for sorted-out files.
	for (const file of files) gone.push(await binFile(file.id, piece.detail!.id));
	const named = (what: Gone) => files.filter((_, i) => gone[i] === what).map((file) => file.fileName);
	return { aside: named('aside'), kept: named('kept') };
}
