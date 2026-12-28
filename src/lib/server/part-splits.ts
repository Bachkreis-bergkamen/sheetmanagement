import { imageType } from '#lib/album/album.ts';
import { config } from '#lib/config/index.ts';
import { MAX_SHEET_PAGES, proposalProblem, type SplitProposal } from '#lib/music/board/split-proposal.ts';
import type { Part } from '#lib/music/types.ts';
import { photoFiles } from './album.ts';
import { MemoryPhotoFiles, type PhotoFiles } from './album-store.ts';
import { readState, recordIn, stringsIn, writeState } from './app-state.ts';
import { getArchiveIndex } from './archive-index.ts';
import { getStore } from './db/index.ts';
import { isDemo } from './env.ts';
import { demoState } from './feature-store.ts';
import { getLibrary, type LibraryPiece } from './library.ts';
import { slotName } from './naming.ts';
import { driveWriteEnabled } from './services.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * Percussion scanned as one pile per piece, cut into its parts (/stuecke/aufteilen). The browser
 * draws the tops of each file's pages on one sheet, an assistant says over MCP which pages are
 * which part, and an organiser confirms; only then does the browser cut the file. Sheets and
 * proposals are kept only until then: sheets with the album's images, the rest as one state.
 */

const KEY = 'part-splits';
const PDF = 'application/pdf';
const FAMILY = 'schlagwerk';
export const MAX_SHEET_BYTES = 2 * 1024 * 1024;

interface PreparedFile {
	pieceId: string;
	/** Drive's version of the file the sheet shows; a newer one is prepared again. */
	modified: string;
	pages: number;
	bytes: number;
	proposal?: SplitProposal;
}

interface SplitState {
	files: Record<string, PreparedFile>;
	/** Files that are one part, as "<piece>/<file name>": not asked about again. */
	settled: string[];
}

/** The demo has no assistant to ask: its one pile (demo/data.ts) gets this proposal. */
const DEMO_PROPOSAL: SplitProposal = { parts: [{ part: 'Percussion 1', pages: '1-2' }, { part: 'Percussion 2', pages: '3' }, { part: 'Mallet Percussion', pages: '4' }] };

const demoFiles = demoState(() => new MemoryPhotoFiles());
const sheets = (): PhotoFiles | null => (isDemo() ? demoFiles() : photoFiles());
const sheetKey = (fileId: string) => `aufteilen-${fileId}`;

/** Whether files can be cut from the app at all: it needs to write to Drive and somewhere to keep the sheets. */
export const splitsEnabled = () => driveWriteEnabled() && !!sheets();

const read = () =>
	readState(KEY, (value): SplitState => {
		const state = recordIn<unknown>(value);
		return { files: recordIn<PreparedFile>(state.files), settled: stringsIn(state.settled) };
	});

/** One change at a time: the browser prepares files while an assistant may already send proposals. */
const change = <T>(edit: (state: SplitState) => T): Promise<T> =>
	withSheetLock(async () => {
		const state = await read();
		const result = edit(state);
		await writeState(KEY, state);
		return result;
	});

const settledKey = (pieceId: string, fileName: string) => `${pieceId}/${fileName.toLowerCase()}`;

const isPercussion = (part: Part) => part.instruments.some((name) => config.instruments.find((instrument) => instrument.name === name)?.family === FAMILY);

/** A file that may hold several parts: percussion under a name without a number ("Percussion", not "Percussion II"). */
export const mayHoldSeveral = (part: Part) =>
	part.section === '' && part.mimeType === PDF && part.status === 'ok' && part.kind !== 'partitur' && part.kind !== 'solo' && isPercussion(part) && !(part.voices.length === 1 && part.voices[0].numbers.length === 1);

interface Candidate {
	piece: LibraryPiece;
	part: Part;
	modified: string;
	prepared?: PreparedFile;
}

/** The files to look at, in the archive's order, each with what is known of it. */
async function candidates(): Promise<Candidate[]> {
	const [state, library, index, checks] = await Promise.all([read(), getLibrary(), getArchiveIndex(), getStore().partChecks()]);
	const folders = new Map(index.value.pieces.map((piece) => [piece.folderId, piece]));
	const pages = new Map(checks.map((check) => [`${check.fileId}|${check.modified}`, check.pages]));
	const settled = new Set(state.settled);
	return library.pieces.flatMap((piece) => {
		const parts = piece.detail?.parts.filter(mayHoldSeveral) ?? [];
		if (!parts.length) return [];
		const files = new Map(folders.get(piece.detail!.id)?.files.map((file) => [file.id, file.modifiedTime ?? '']));
		return parts.flatMap((part): Candidate[] => {
			const modified = files.get(part.id) ?? '';
			if (settled.has(settledKey(piece.id, part.fileName)) || pages.get(`${part.id}|${modified}`) === 1) return [];
			const prepared = state.files[part.id];
			return [{ piece, part, modified, ...(prepared?.modified === modified ? { prepared } : {}) }];
		});
	});
}

/** The PDF of another name in the folder that a cut for `name` would meet. */
const taken = (piece: LibraryPiece, fileId: string, name: string) =>
	piece.detail!.parts.find((part) => part.section === '' && part.mimeType === PDF && part.id !== fileId && part.fileName.toLowerCase() === name.toLowerCase());

/** For /stuecke/aufteilen: what the browser still has to draw, how many wait for an assistant, and the proposals. */
export async function splitsPage() {
	const all = await candidates();
	return {
		toPrepare: all.filter(({ prepared }) => !prepared).map(({ piece, part, modified }) => ({ id: part.id, title: piece.title, fileName: part.fileName, modified })),
		waiting: all.filter(({ prepared }) => prepared && !prepared.proposal).length,
		proposals: all.flatMap(({ piece, part, prepared }) => {
			if (!prepared?.proposal) return [];
			const { proposal, pages } = prepared;
			return [
				{
					id: part.id,
					pieceId: piece.id,
					title: piece.title,
					fileName: part.fileName,
					label: part.label,
					status: part.status,
					mimeType: part.mimeType,
					pages,
					parts: proposal.parts.map((each) => {
						const name = slotName(piece.detail!, each.part);
						const there = name ? taken(piece, part.id, name) : undefined;
						return { ...each, name, ...(there ? { exists: { id: there.id, fileName: there.fileName } } : {}) };
					}),
					leaveOut: proposal.leaveOut ?? '',
					note: proposal.note ?? '',
					unsure: !!proposal.unsure
				}
			];
		})
	};
}

/** A file's sheet from the browser; one page alone holds one part and is settled. What is wrong, else null. */
export async function savePrepared({ fileId, modified, pages, image }: { fileId: string; modified: string; pages: number; image: Uint8Array | null }): Promise<'gone' | 'bad' | null> {
	const found = (await candidates()).find(({ part }) => part.id === fileId);
	const files = sheets();
	if (!files || !found || found.modified !== modified) return 'gone';
	const { piece, part } = found;
	if (pages === 1) {
		await change((state) => settle(state, piece.id, [part.fileName]));
		return null;
	}
	const type = image && imageType(image);
	if (!image || !type || image.length > MAX_SHEET_BYTES || !Number.isInteger(pages) || pages < 2 || pages > MAX_SHEET_PAGES) return 'bad';
	await files.put(sheetKey(fileId), 'full', image, type);
	await change((state) => void (state.files[fileId] = { pieceId: piece.id, modified, pages, bytes: image.length, ...(isDemo() && pages === 4 ? { proposal: DEMO_PROPOSAL } : {}) }));
	return null;
}

export const sheetOf = async (fileId: string) => (await sheets()?.get(sheetKey(fileId), 'full')) ?? null;

function settle(state: SplitState, pieceId: string, fileNames: string[]) {
	state.settled = [...new Set([...state.settled, ...fileNames.map((name) => settledKey(pieceId, name))])];
}

/** A file was cut into `parts`, or stays as it is (none): neither its parts nor the file, where it is still there (`kept`), are asked about again. */
export async function finishSplit(pieceId: string, fileId: string, parts: string[], kept = false): Promise<boolean> {
	const piece = (await getLibrary()).piecesById.get(pieceId);
	if (!piece?.detail) return false;
	const own = piece.detail.parts.find((part) => part.id === fileId);
	const names = [...parts.map((part) => slotName(piece.detail!, part)), ...(kept || !parts.length ? [own?.fileName] : [])];
	await change((state) => {
		delete state.files[fileId];
		settle(state, pieceId, names.filter((name) => name !== undefined));
	});
	await sheets()?.remove(sheetKey(fileId)).catch((cause) => console.error('Removing a sheet of page tops failed:', cause));
	return true;
}

// ---------------------------------------------------------------- for the assistant

/** Files per call, and their pictures' bytes together: clients take about 1 MB, a third more as base64. */
const MAX_LISTED = 8;
const LISTED_BYTES = 600_000;

async function bytesOf(body: ReadableStream | Uint8Array): Promise<Uint8Array> {
	return body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
}

/** The next files without a proposal, each with its sheet. */
export async function nextSheets() {
	const all = await candidates();
	const open = all.filter(({ prepared }) => prepared && !prepared.proposal);
	const shown: typeof open = [];
	let bytes = 0;
	for (const each of open) {
		if (shown.length && (shown.length === MAX_LISTED || bytes + each.prepared!.bytes > LISTED_BYTES)) break;
		shown.push(each);
		bytes += each.prepared!.bytes;
	}
	const files = await Promise.all(
		shown.map(async ({ piece, part, prepared }) => {
			const sheet = await sheetOf(part.id);
			const others = piece.detail!.parts.filter((other) => other.id !== part.id && other.section === '' && other.status === 'ok' && isPercussion(other)).map((other) => other.label);
			return {
				about: { file: part.id, piece: piece.title, name: part.label, pages: prepared!.pages, ...(others.length ? { alsoThere: others } : {}) },
				sheet: sheet && { bytes: await bytesOf(sheet.body), type: sheet.type }
			};
		})
	);
	return { left: open.length - shown.length, notPrepared: all.filter(({ prepared }) => !prepared).length, files };
}

export type SplitEntry = { file: string; keep?: boolean } & Partial<SplitProposal>;

/** Takes an assistant's proposals; nothing changes in Drive. What couldn't be taken comes back with the reason. */
export async function proposeSplits(entries: SplitEntry[]) {
	const byId = new Map((await candidates()).map((each) => [each.part.id, each]));
	const skipped: { file: string; reason: string }[] = [];
	const proposals = new Map<string, SplitProposal>();
	const kept: Candidate[] = [];
	const exists: { file: string; parts: string[] }[] = [];
	for (const { file, keep, parts = [], leaveOut, note, unsure } of entries) {
		const found = byId.get(file);
		const skip = (reason: string) => void skipped.push({ file, reason });
		if (!found?.prepared) {
			skip('no such file waits; call split_sheets');
			continue;
		}
		if (keep) {
			if (parts.length) skip('either keep or parts, not both');
			else kept.push(found);
			continue;
		}
		const proposal: SplitProposal = { parts, ...(leaveOut ? { leaveOut } : {}), ...(note ? { note } : {}), ...(unsure ? { unsure } : {}) };
		const problem = proposalProblem(proposal, found.prepared.pages);
		if (problem) {
			skip(problem);
			continue;
		}
		const names = parts.map(({ part }) => slotName(found.piece.detail!, part));
		const unread = names.findIndex((name) => !name);
		if (unread >= 0) {
			skip(`the archive has no instrument for "${parts[unread].part}"`);
			continue;
		}
		if (new Set(names.map((name) => name!.toLowerCase())).size < names.length) {
			skip('two parts get the same file name; number them or join their pages');
			continue;
		}
		proposals.set(file, proposal);
		const there = parts.filter((_, i) => taken(found.piece, file, names[i]!)).map(({ part }) => part);
		if (there.length) exists.push({ file, parts: there });
	}
	await change((state) => {
		for (const [file, proposal] of proposals) if (state.files[file]) state.files[file].proposal = proposal;
		for (const { piece, part } of kept) {
			delete state.files[part.id];
			settle(state, piece.id, [part.fileName]);
		}
	});
	await Promise.all(kept.map(({ part }) => sheets()?.remove(sheetKey(part.id)).catch(() => {})));
	return { proposed: proposals.size, ...(kept.length ? { kept: kept.length } : {}), ...(exists.length ? { alreadyInArchive: exists } : {}), ...(skipped.length ? { skipped } : {}) };
}
