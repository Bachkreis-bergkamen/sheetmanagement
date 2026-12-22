import { config } from '#lib/config/index.ts';
import { planShortcuts, programFor, wantedFolders, type FolderEntry, type WantedPiece } from '#lib/repertoire/current-program.ts';
import { getArchiveIndex, programInArchiveIndex } from './archive-index.ts';
import { folderUrl } from './catalog.ts';
import { driveAccountClient } from './drive-account.ts';
import { GoogleApiError } from './google/client.ts';
import { createFolder, createShortcut, getFile, listChildren, trashFile, FOLDER_MIME, SHORTCUT_MIME } from './google/drive.ts';
import { sameOrchestra } from '#lib/repertoire/orchestras.ts';
import { isPastConcert, programOf, type Library, type LibraryConcert } from './library.ts';
import { driveWriteEnabled, getGoogle, programFolderIds } from './services.ts';

/**
 * "01 | Aktuelles Programm" kept in step with a concert's programme (#60): one shortcut per
 * piece in the orchestra's programme folder, made and taken out by the app instead of by hand.
 * Opt-in: it needs DRIVE_WRITE=true and DRIVE_CURRENT_PROGRAM_FOLDER_ID, and the service
 * account as editor of that folder.
 */

/** No folder to sync into: several and nothing to choose by, or none for the orchestra and nowhere to make one. */
export class NoProgramFolderError extends Error {
	constructor(readonly reason: 'ambiguous' | 'none') {
		super(reason === 'ambiguous' ? 'Several programme folders and no orchestra to choose by' : 'No programme folder for the orchestra');
		this.name = 'NoProgramFolderError';
	}
}

export function currentProgramAvailable(): boolean {
	return driveWriteEnabled() && programFolderIds().length > 0;
}

/** The folders to link for the orchestra's pieces that have one in the archive, in programme order: whole, or the movements played (#361). */
function wantedPieces(concert: LibraryConcert, library: Library, orchestra: string | undefined): WantedPiece[] {
	return programOf(concert, orchestra).flatMap((item) => {
		const piece = item.pieceId ? library.piecesById.get(item.pieceId) : undefined;
		return piece?.detail ? wantedFolders(piece.detail, item) : [];
	});
}

/** Per piece, the folders to link: a piece played twice ("1. Satz", later "4. Satz") gets both. */
function foldersByPiece(wanted: WantedPiece[]): Map<string, string[]> {
	const byPiece = new Map<string, string[]>();
	for (const { pieceId, folderId } of wanted) byPiece.set(pieceId, [...new Set([...(byPiece.get(pieceId) ?? []), folderId])]);
	return byPiece;
}

/** Which piece a linked folder belongs to: the piece's own, or one of its subfolders. */
function pieceOfFolder(library: Library): Map<string, string> {
	return new Map(library.pieces.flatMap((piece) => [[piece.id, piece.id] as const, ...(piece.detail?.sections ?? []).map((section) => [section.folderId, piece.id] as const)]));
}

export interface CurrentProgramStatus {
	/** The programme folder's name, e.g. "Ehemaligenorchester"; none yet: it's made on the first run. */
	program?: string;
	/** Pieces of the concert that are in that programme already. */
	linked: number;
	/** Pieces of the concert with sheet music in Drive. */
	total: number;
	/** In the programme folder but not in this concert. */
	extra: string[];
}

/**
 * From the archive index, so the concert page needs no extra Drive request. One orchestra's
 * programme of the concert; a concert several orchestras play has one folder for each.
 */
export function currentProgramStatus(concert: LibraryConcert, library: Library, orchestra = concert.orchestras[0]): CurrentProgramStatus {
	const programs = library.catalog.ok ? library.catalog.catalog.programs : [];
	const program = programFor(programs, orchestra);
	const wanted = foldersByPiece(wantedPieces(concert, library, orchestra));
	const ids = new Set(wanted.keys());
	const inProgram = program ? library.pieces.filter((piece) => piece.programs.includes(program)) : [];
	// Linked as the programme plays it: the whole piece, or just the movements played (#361).
	const linkedRight = ([id, folders]: [string, string[]]) => {
		const piece = inProgram.find((other) => other.id === id);
		const links = piece && (piece.detail?.programLinks?.[program!] ?? [id]);
		return !!links && links.length === folders.length && folders.every((folder) => links.includes(folder));
	};
	return {
		program,
		linked: [...wanted].filter(linkedRight).length,
		total: wanted.size,
		extra: inProgram.filter((piece) => !ids.has(piece.id)).map((piece) => piece.title)
	};
}

/** The orchestra's next concert with a date, today's included; for no orchestra, the next naming none. */
export function nextConcert(library: Library, orchestra: string | undefined): LibraryConcert | undefined {
	const plays = (other: LibraryConcert) =>
		orchestra ? other.orchestras.some((name) => sameOrchestra(name, orchestra)) : !other.orchestras.length;
	return library.concerts
		.filter((other) => plays(other) && !isPastConcert(other, library.today) && other.dateKey)
		.sort((a, b) => a.dateKey.localeCompare(b.dateKey))[0];
}

/** Whether the concert's programme is the one to keep in the orchestra's folder: its next concert. */
export function isCurrentConcert(concert: LibraryConcert, library: Library, orchestra = concert.orchestras[0]): boolean {
	if (isPastConcert(concert, library.today)) return false;
	const next = nextConcert(library, orchestra);
	return !next || next.id === concert.id;
}

/** The folder holds exactly the concert's pieces already: nothing to write in Drive. */
export function currentProgramInStep(status: CurrentProgramStatus): boolean {
	return status.linked === status.total && !status.extra.length;
}

export interface CurrentProgramResult {
	/** Whose programme was synced. */
	orchestra?: string;
	folderName: string;
	folderUrl: string;
	added: string[];
	removed: string[];
	/** To be taken out, but the service account may not: someone else's shortcut. */
	stuck: string[];
}

/**
 * For the pieces a sync changed, the folders the programme links now: the shortcuts that were
 * there and stayed, and the ones just made. An empty list: the piece is out of the programme.
 */
function linksAfter(entries: FolderEntry[], wanted: WantedPiece[], added: WantedPiece[], removed: FolderEntry[], library: Library): Map<string, string[]> {
	const pieceOf = pieceOfFolder(library);
	const gone = new Set(removed.map((entry) => entry.id));
	const folders = [...entries.filter((entry) => !entry.program && !gone.has(entry.id)).flatMap((entry) => entry.targetId ?? []), ...added.map((piece) => piece.folderId)];
	const changed = new Set([...added.map((piece) => piece.pieceId), ...removed.flatMap((entry) => pieceOf.get(entry.targetId ?? '') ?? [])]);
	const links = new Map([...changed].map((id) => [id, [] as string[]]));
	for (const folder of new Set(folders)) {
		const id = pieceOf.get(folder) ?? wanted.find((piece) => piece.folderId === folder)?.pieceId;
		if (id && links.has(id)) links.get(id)!.push(folder);
	}
	return links;
}

/** Makes the orchestra's folder match its programme: shortcuts in, shortcuts to other pieces out (into the bin). */
export async function syncCurrentProgram(concert: LibraryConcert, library: Library, orchestra = concert.orchestras[0]): Promise<CurrentProgramResult> {
	const { client } = getGoogle();
	const roots = programFolderIds();
	const pattern = config.naming.programFolderPattern;

	// Read like the archive index does: a configured folder named "Programm …" is a programme
	// itself, any other (like "01 | Aktuelles Programm") holds the "Programm …" folders.
	const named = (name: string) => pattern.exec(name)?.[1]?.trim();
	const configured = await Promise.all(roots.map((id) => getFile(client, id)));
	const containers = configured.filter((folder) => !named(folder.name));
	const inside = containers.length ? await listChildren(client, containers.map((folder) => folder.id)) : [];
	const folders = [...configured, ...inside.filter((entry) => entry.mimeType === FOLDER_MIME)].flatMap((entry) => {
		const name = named(entry.name);
		return name ? [{ id: entry.id, folderName: entry.name, name }] : [];
	});

	let target = folders.find((folder) => folder.name === programFor(folders.map((other) => other.name), orchestra));
	if (!target && !folders.length && containers.length) {
		// No programme folders at all: the current-programme folder itself is the one programme.
		target = { id: containers[0].id, folderName: containers[0].name, name: containers[0].name };
	} else if (!target && !orchestra) {
		// Several programmes and no orchestra to choose by: better nothing than the wrong one.
		throw new NoProgramFolderError('ambiguous');
	} else if (!target) {
		// The orchestra's own folder, next to the others; never inside another orchestra's.
		if (!containers.length) throw new NoProgramFolderError('none');
		const folderName = `Programm ${orchestra}`;
		const made = await createFolder(client, folderName, containers[0].id);
		target = { id: made.id, folderName, name: orchestra ?? '' };
	}

	const entries = (await listChildren(client, [target.id])).map((entry) => ({
		id: entry.id,
		name: entry.name,
		targetId: entry.mimeType === SHORTCUT_MIME ? entry.shortcutDetails?.targetId : undefined,
		program: named(entry.name) !== undefined
	}));
	const wanted = wantedPieces(concert, library, orchestra);
	const plan = planShortcuts(entries, wanted);
	// All at once: each is its own shortcut, and waiting for one before the next only adds up.
	const created = await Promise.allSettled(plan.create.map((piece) => createShortcut(client, piece.name, piece.folderId, target.id)));
	// In "My Drive" only a file's owner may bin it. A shortcut made by hand is binned as the
	// connected account (the archive's owner, #193); one that neither may bin stays, and is named.
	const owner = plan.trash.length ? await driveAccountClient().catch(() => null) : null;
	const refused = (cause: unknown) => cause instanceof GoogleApiError && cause.status === 403;
	const stuck = new Set<FolderEntry>();
	const trashed = await Promise.allSettled(
		plan.trash.map((entry) =>
			trashFile(client, entry.id).catch(async (cause) => {
				if (!refused(cause)) throw cause;
				if (owner) {
					try {
						return await trashFile(owner, entry.id);
					} catch (ownerCause) {
						if (!refused(ownerCause) && !(ownerCause instanceof GoogleApiError && ownerCause.status === 404)) throw ownerCause;
					}
				}
				stuck.add(entry);
			})
		)
	);
	const added = plan.create.filter((_, i) => created[i].status === 'fulfilled');
	const removed = plan.trash.filter((entry, i) => trashed[i].status === 'fulfilled' && !stuck.has(entry));
	// The archive index knows the programmes: the change is written into it, not crawled again.
	// Only for a "Programm …" folder; the index names a plain current-programme folder its own way.
	const program = named(target.folderName);
	const patched = !!program && (await programInArchiveIndex(program, linksAfter(entries, wanted, added, removed, library)).catch(() => false));
	if (!patched) await getArchiveIndex({ force: true }).catch((cause) => console.error('Refreshing the archive failed:', cause));
	const failed = [...created, ...trashed].find((result) => result.status === 'rejected');
	if (failed) throw failed.reason;
	return {
		orchestra,
		folderName: target.folderName,
		folderUrl: folderUrl(target.id),
		added: added.map((piece) => piece.name),
		removed: removed.map((entry) => entry.name),
		stuck: [...stuck].map((entry) => entry.name)
	};
}
