import { GoogleApiError, type GoogleClient } from './client.ts';

const FILES_URL = 'https://www.googleapis.com/drive/v3/files';

export const FOLDER_MIME = 'application/vnd.google-apps.folder';
export const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';

export interface DriveFile {
	id: string;
	name: string;
	mimeType: string;
	modifiedTime?: string;
	/** When the file was made in Drive: uploaded, copied or created there. */
	createdTime?: string;
	size?: string;
	parents?: string[];
	shortcutDetails?: { targetId: string; targetMimeType: string };
	/** The app's own notes on a file, which nobody else sees; see ORIGINAL. */
	appProperties?: Record<string, string>;
}

interface FileListPage {
	files?: DriveFile[];
	nextPageToken?: string;
}

const FIELDS =
	'nextPageToken, files(id, name, mimeType, modifiedTime, createdTime, size, parents, appProperties, shortcutDetails(targetId, targetMimeType))';

/**
 * Drive's query language has no "descendants of" filter, and Workers on the free plan
 * may make only 50 requests per invocation. So children of many folders are listed in
 * one query (`'a' in parents or 'b' in parents …`), in batches of this size.
 */
export const PARENTS_PER_QUERY = 40;

/**
 * A string literal for Drive's query language. Backslashes are escaped first, then
 * quotes; otherwise a trailing backslash would escape the closing quote.
 */
export function queryString(value: string): string {
	return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** Lists the direct children of many folders with as few requests as possible. */
export async function listChildren(client: GoogleClient, folderIds: string[]): Promise<DriveFile[]> {
	const files: DriveFile[] = [];
	for (let i = 0; i < folderIds.length; i += PARENTS_PER_QUERY) {
		const batch = folderIds.slice(i, i + PARENTS_PER_QUERY);
		const parents = batch.map((id) => `${queryString(id)} in parents`).join(' or ');
		files.push(
			...(await client.paginate<FileListPage, DriveFile>(
				FILES_URL,
				{
					q: `(${parents}) and trashed = false`,
					fields: FIELDS,
					pageSize: 1000,
					orderBy: 'name',
					supportsAllDrives: true,
					includeItemsFromAllDrives: true
				},
				(page) => page.files
			))
		);
	}
	return files;
}

const CHANGES_URL = 'https://www.googleapis.com/drive/v3/changes';

/** One entry of Drive's changes list: a file that was added, changed, moved, trashed or deleted. */
export interface DriveChange {
	fileId: string;
	/** Deleted for good, or no longer shared with the service account: `file` is missing then. */
	removed?: boolean;
	file?: DriveFile & { trashed?: boolean };
}

interface ChangeListPage {
	changes?: DriveChange[];
	nextPageToken?: string;
	newStartPageToken?: string;
}

/** Where the changes list starts now: changes after this moment are listed from this token. */
export async function getStartPageToken(client: GoogleClient): Promise<string> {
	const answer = await client.request<{ startPageToken: string }>(`${CHANGES_URL}/startPageToken`, {
		params: { supportsAllDrives: true }
	});
	return answer.startPageToken;
}

/**
 * Every change to the files the service account can see since `pageToken`, and the token to
 * start from next time. Null when there are more than `maxPages` pages (1000 changes each):
 * reading them all would cost more than reading the archive again.
 */
export async function listChanges(
	client: GoogleClient,
	pageToken: string,
	maxPages = 5
): Promise<{ changes: DriveChange[]; newStartPageToken: string } | null> {
	const changes: DriveChange[] = [];
	let token: string | undefined = pageToken;
	for (let page = 0; page < maxPages && token; page++) {
		const answer: ChangeListPage = await client.request<ChangeListPage>(CHANGES_URL, {
			params: {
				pageToken: token,
				pageSize: 1000,
				includeRemoved: true,
				spaces: 'drive',
				supportsAllDrives: true,
				includeItemsFromAllDrives: true,
				fields: `nextPageToken, newStartPageToken, changes(fileId, removed, file(id, name, mimeType, modifiedTime, createdTime, size, parents, trashed, shortcutDetails(targetId, targetMimeType)))`
			}
		});
		changes.push(...(answer.changes ?? []));
		if (answer.newStartPageToken) return { changes, newStartPageToken: answer.newStartPageToken };
		token = answer.nextPageToken;
	}
	return null;
}

/** Whether a file is a folder, or a shortcut pointing to one. */
export function isFolderLike(file: DriveFile): boolean {
	return (
		file.mimeType === FOLDER_MIME ||
		(file.mimeType === SHORTCUT_MIME && file.shortcutDetails?.targetMimeType === FOLDER_MIME)
	);
}

/** The id to use for a file's content: the target for shortcuts, else its own id. */
export function contentId(file: DriveFile): string {
	return file.mimeType === SHORTCUT_MIME && file.shortcutDetails ? file.shortcutDetails.targetId : file.id;
}

export function getFile(client: GoogleClient, fileId: string): Promise<DriveFile> {
	return client.request<DriveFile>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
		params: { fields: 'id, name, mimeType, modifiedTime', supportsAllDrives: true }
	});
}

/**
 * The file as Drive has it now, or undefined when it is in the bin or gone for good. For a
 * check against the cached archive, which learns of deletions only with the next refresh.
 */
export async function liveFile(client: GoogleClient, fileId: string): Promise<DriveFile | undefined> {
	try {
		const file = await client.request<DriveFile & { trashed?: boolean }>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
			params: { fields: 'id, name, mimeType, parents, trashed', supportsAllDrives: true }
		});
		return file.trashed ? undefined : file;
	} catch (cause) {
		if (cause instanceof GoogleApiError && cause.status === 404) return undefined;
		throw cause;
	}
}

/** Adds a comment to a file (shown in Drive's comment panel). Returns the comment id. */
export async function createComment(client: GoogleClient, fileId: string, content: string): Promise<string> {
	const comment = await client.request<{ id: string }>(`${FILES_URL}/${encodeURIComponent(fileId)}/comments`, {
		method: 'POST',
		params: { fields: 'id' },
		body: { content }
	});
	return comment.id;
}

/** Resolves or reopens a comment with a reply, as a person would in Drive. */
export async function replyToComment(
	client: GoogleClient,
	fileId: string,
	commentId: string,
	action: 'resolve' | 'reopen',
	content: string
): Promise<void> {
	await client.request(
		`${FILES_URL}/${encodeURIComponent(fileId)}/comments/${encodeURIComponent(commentId)}/replies`,
		{ method: 'POST', params: { fields: 'id' }, body: { action, content } }
	);
}

export function renameFile(client: GoogleClient, fileId: string, name: string): Promise<DriveFile> {
	return client.request<DriveFile>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
		method: 'PATCH',
		params: { fields: 'id, name', supportsAllDrives: true },
		body: { name }
	});
}

/** An empty Google Doc in a folder, e.g. the placeholder "<Titel> - <Stimme> - FEHLT". */
export function createGoogleDoc(client: GoogleClient, name: string, folderId: string): Promise<DriveFile> {
	return client.request<DriveFile>(FILES_URL, {
		method: 'POST',
		params: { fields: 'id, name', supportsAllDrives: true },
		body: { name, mimeType: 'application/vnd.google-apps.document', parents: [folderId] }
	});
}

/** A folder inside another, e.g. "Programm A-Orchester" in the current-programme folder (#60). */
export function createFolder(client: GoogleClient, name: string, parentId: string): Promise<DriveFile> {
	return client.request<DriveFile>(FILES_URL, {
		method: 'POST',
		params: { fields: 'id, name', supportsAllDrives: true },
		body: { name, mimeType: FOLDER_MIME, parents: [parentId] }
	});
}

/** A shortcut to a folder or file, as people make them by hand with "Verknüpfung hinzufügen". */
export function createShortcut(client: GoogleClient, name: string, targetId: string, parentId: string): Promise<DriveFile> {
	return client.request<DriveFile>(FILES_URL, {
		method: 'POST',
		params: { fields: 'id, name', supportsAllDrives: true },
		body: { name, mimeType: SHORTCUT_MIME, parents: [parentId], shortcutDetails: { targetId } }
	});
}

/** Into the bin, not deleted: whoever owns it can take it out again for 30 days. */
export function trashFile(client: GoogleClient, fileId: string): Promise<DriveFile> {
	return client.request<DriveFile>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
		method: 'PATCH',
		params: { fields: 'id, name', supportsAllDrives: true },
		body: { trashed: true }
	});
}

/** From one folder into another, for a file that may be changed but not binned. */
export function moveFile(client: GoogleClient, fileId: string, from: string, to: string): Promise<DriveFile> {
	return client.request<DriveFile>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
		method: 'PATCH',
		params: { removeParents: from, addParents: to, fields: 'id, name', supportsAllDrives: true },
		body: {}
	});
}

/** A file's content (e.g. a PDF), as a response to stream on. */
export function downloadFile(client: GoogleClient, fileId: string, range?: string): Promise<Response> {
	return client.fetchRaw(`${FILES_URL}/${encodeURIComponent(fileId)}`, { alt: 'media', supportsAllDrives: true }, range ? { range } : {});
}

/** The app property naming the revision a scan had before the app straightened it (#455). */
export const ORIGINAL = 'straightenedFrom';

const revisionUrl = (fileId: string, revisionId: string) => `${FILES_URL}/${encodeURIComponent(fileId)}/revisions/${encodeURIComponent(revisionId)}`;

/** The revision with the file as it was before it was first straightened, if it was. */
export async function originalRevision(client: GoogleClient, fileId: string): Promise<string | undefined> {
	const file = await client.request<DriveFile>(`${FILES_URL}/${encodeURIComponent(fileId)}`, { params: { fields: 'id, appProperties', supportsAllDrives: true } });
	return file.appProperties?.[ORIGINAL];
}

/**
 * Makes sure Drive keeps the file as it is now, and returns that revision. Drive throws old
 * revisions away after 30 days unless they are marked, and only marked ones can be downloaded.
 */
export async function keepRevision(client: GoogleClient, fileId: string): Promise<string> {
	const { headRevisionId } = await client.request<{ headRevisionId?: string }>(`${FILES_URL}/${encodeURIComponent(fileId)}`, {
		params: { fields: 'headRevisionId', supportsAllDrives: true }
	});
	if (!headRevisionId) throw new Error('Drive names no revision of the file');
	await client.request(revisionUrl(fileId, headRevisionId), { method: 'PATCH', params: { fields: 'id' }, body: { keepForever: true } });
	return headRevisionId;
}

/** A kept revision's content, as a response to stream on. */
export const downloadRevision = (client: GoogleClient, fileId: string, revisionId: string): Promise<Response> => client.fetchRaw(revisionUrl(fileId, revisionId), { alt: 'media' });

const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

/**
 * A new file with its content in one request (Drive's multipart upload, up to 5 MB), for what
 * the Worker writes itself, such as the weekly backup (#186). Larger files go via startUpload().
 */
export function uploadFile(
	client: GoogleClient,
	file: { name: string; mimeType: string; folderId: string; content: string }
): Promise<DriveFile> {
	const boundary = `noten-${crypto.randomUUID()}`;
	const metadata = { name: file.name, mimeType: file.mimeType, parents: [file.folderId] };
	const body = new Blob(
		[
			`--${boundary}\r\ncontent-type: application/json; charset=utf-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
			`--${boundary}\r\ncontent-type: ${file.mimeType}\r\n\r\n${file.content}\r\n--${boundary}--`
		],
		{ type: `multipart/related; boundary=${boundary}` }
	);
	return client.request<DriveFile>(UPLOAD_URL, {
		method: 'POST',
		params: { uploadType: 'multipart', supportsAllDrives: true, fields: 'id, name, mimeType' },
		body
	});
}

/**
 * Opens a resumable upload (#193) and returns its session address. The browser sends the
 * file there itself, so it never passes through the Worker; the address is the permission,
 * and Google lets the page's origin use it. With `replaceId`, the upload is a new revision
 * of that file (history kept in Drive), else a new file in `folderId`. `original` is written
 * with the new revision, so it is never there without the straightened content; without it,
 * an earlier note is cleared, as the new content has nothing to do with it.
 */
export async function startUpload(
	client: GoogleClient,
	file: { name: string; mimeType: string; size: number; folderId: string; replaceId?: string; original?: string },
	origin: string
): Promise<string> {
	const replace = file.replaceId ? `/${encodeURIComponent(file.replaceId)}` : '';
	const response = await client.send(UPLOAD_URL + replace, {
		method: replace ? 'PATCH' : 'POST',
		params: { uploadType: 'resumable', supportsAllDrives: true, fields: 'id, name, mimeType' },
		body: replace ? { name: file.name, appProperties: { [ORIGINAL]: file.original ?? null } } : { name: file.name, mimeType: file.mimeType, parents: [file.folderId] },
		headers: { origin, 'x-upload-content-type': file.mimeType, 'x-upload-content-length': String(file.size) }
	});
	const location = response.headers.get('location');
	if (!location) throw new Error('Drive opened no upload session');
	return location;
}

/** Sending a whole scan takes longer than a question to Drive does. */
const SEND_TIMEOUT_MS = 60_000;

/** Sends a file's content to the address startUpload() gave, for what the Worker itself has at hand. */
export async function sendUpload(client: GoogleClient, session: string, content: Blob): Promise<void> {
	await client.send(session, { method: 'PUT', body: content, timeoutMs: SEND_TIMEOUT_MS });
}
