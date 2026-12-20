import { config } from '#lib/config/index.ts';
import { germanCollator } from '#lib/text.ts';
import { cached, patchCached, type CachedResult } from './cache.ts';
import { buildDriveIndex, INDEX_VERSION, updateDriveIndex, type DriveIndex, type IndexedPiece } from './drive-index.ts';
import { appEnv, isDemo, runInBackground } from './env.ts';
import { getGoogle, programFolderIds, requireSetting } from './services.ts';

/**
 * How soon changes made directly in Drive show up (the app's own are patched in at once). An
 * update reads only Drive's changes list, so every run of the cron job (each 10 minutes) does one.
 */
const INDEX_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * The archive index, served from cache. Building it walks the whole archive in Drive, far
 * beyond the free plan's 10 ms CPU, so a visitor's request never builds or refreshes it
 * (Error 1102, and a 20 s wait that ended in CacheTimeoutError): the cron job does (`build`),
 * and after the app's own changes `force` does, or patchCached puts them in. With nothing
 * cached yet it throws CacheMissError. The demo has no KV and a small archive, so it builds.
 *
 * With an index cached, both only update it from Drive's changes list (updateDriveIndex),
 * which reads just what changed; `full` reads the whole archive again ("Archiv neu einlesen").
 */
export function getArchiveIndex({ force = false, build = false, full = false } = {}): Promise<CachedResult<DriveIndex>> {
	const archiveFolderId = requireSetting('DRIVE_ARCHIVE_FOLDER_ID');
	const programs = programFolderIds();
	const { client } = getGoogle();
	const kv = appEnv().CACHE;
	const options = {
		archiveFolderId,
		categoryFolderPattern: config.naming.categoryFolderPattern,
		programFolderIds: programs,
		programFolderPattern: config.naming.programFolderPattern,
		// The demo's Drive is in memory and has no changes list.
		trackChanges: !isDemo()
	};
	return cached({
		readOnly: !build && !isDemo() && !!kv,
		waitForRefresh: build,
		key: archiveIndexKey(archiveFolderId, programs),
		maxAgeMs: INDEX_MAX_AGE_MS,
		build: (previous) =>
			previous?.version === INDEX_VERSION && !full && !isDemo()
				? updateDriveIndex(client, previous, options)
				: buildDriveIndex(client, options),
		kv,
		waitUntil: runInBackground,
		force
	});
}

const archiveIndexKey = (archiveFolderId: string, programs: string[]) => `drive-index:v${INDEX_VERSION}:${[archiveFolderId, ...programs].join(',')}`;

/**
 * Writes new file names into the cached archive index, by file id. Much faster than
 * crawling the whole archive again after a rename; the regular refresh still follows.
 */
export async function renameInArchiveIndex(names: Map<string, string>): Promise<boolean> {
	if (!names.size) return true;
	const rename = <F extends { id: string; name: string }>(file: F): F => {
		const name = names.get(file.id);
		return name === undefined ? file : { ...file, name };
	};
	return patchCached<DriveIndex>({
		key: archiveIndexKey(requireSetting('DRIVE_ARCHIVE_FOLDER_ID'), programFolderIds()),
		kv: appEnv().CACHE,
		waitUntil: runInBackground,
		update: (index) => ({
			...index,
			pieces: index.pieces.map((piece) => ({ ...piece, files: piece.files.map(rename) })),
			categoryFiles: index.categoryFiles.map((group) => ({ ...group, files: group.files.map(rename) }))
		})
	});
}

/**
 * Puts one piece folder into the cached archive index as it is now: a folder just made, or
 * one with new files (#193). Like renameInArchiveIndex, much faster than a new crawl.
 */
export async function putInArchiveIndex(piece: IndexedPiece): Promise<boolean> {
	return patchCached<DriveIndex>({
		key: archiveIndexKey(requireSetting('DRIVE_ARCHIVE_FOLDER_ID'), programFolderIds()),
		kv: appEnv().CACHE,
		waitUntil: runInBackground,
		update: (index) => ({
			...index,
			pieces: [...index.pieces.filter((other) => other.folderId !== piece.folderId), piece].sort((a, b) => germanCollator.compare(a.name, b.name))
		})
	});
}

/**
 * Writes a programme sync into the cached archive index (#60): for each piece it touched, the
 * folders the programme links now (the piece's own, or some of its movements' (#361)); none:
 * it's out of the programme. A new crawl would cost about as many Google requests as the
 * sync itself, and with two orchestras synced at once the free plan's 50 per call ran out
 * half-way through the second one.
 */
export async function programInArchiveIndex(program: string, links: Map<string, string[]>): Promise<boolean> {
	if (!links.size) return true;
	const linked = [...links.values()].some((folders) => folders.length);
	return patchCached<DriveIndex>({
		key: archiveIndexKey(requireSetting('DRIVE_ARCHIVE_FOLDER_ID'), programFolderIds()),
		kv: appEnv().CACHE,
		waitUntil: runInBackground,
		update: (index) => ({
			...index,
			programs: index.programs.includes(program) || !linked ? index.programs : [...index.programs, program],
			pieces: index.pieces.map((piece) => {
				const folders = links.get(piece.folderId);
				if (!folders) return piece;
				const programLinks = { ...piece.programLinks };
				delete programLinks[program];
				const whole = folders.length === 1 && folders[0] === piece.folderId;
				if (folders.length && !whole) programLinks[program] = folders;
				const programs = piece.programs ?? [];
				const patched: IndexedPiece = {
					...piece,
					programs: !folders.length ? programs.filter((name) => name !== program) : programs.includes(program) ? programs : [...programs, program],
					programLinks
				};
				if (!Object.keys(programLinks).length) delete patched.programLinks;
				return patched;
			})
		})
	});
}
