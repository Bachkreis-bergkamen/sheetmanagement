import type { Part } from '#lib/music/types.ts';
import { readState, recordIn, stringsIn, writeState } from './app-state.ts';
import { getArchiveIndex } from './archive-index.ts';
import { dropPicture, firstPictures, pictureFiles, pictureOf, pictureType, readPicture } from './assistant-pictures.ts';
import { getLibrary, type LibraryPiece } from './library.ts';
import { ALREADY, fillGaps, pieceLine, pieceNamed, withRow } from './mcp/piece-gaps.ts';
import { withSheetLock } from './sheet-lock.ts';

/**
 * Composer and arranger read from the notes themselves (/stuecke/angaben/titelseiten). The
 * browser draws where a piece's files print them, an assistant reads the pictures over MCP and
 * fills what is missing. Where the notes say something else than the archive, it only leaves a
 * remark, and a person decides.
 */

const KEY = 'title-pages';
const PDF = 'application/pdf';
export const MAX_REMARK = 300;

interface Prepared {
	/** The files on the picture and their versions; others are drawn again. */
	version: string;
	bytes: number;
}

interface TitlePages {
	/** By piece id: pictures nobody has read yet. */
	waiting: Record<string, Prepared>;
	/** By piece id: what the notes print differently; its picture stays until someone looked. */
	remarks: Record<string, string>;
	/** Pieces that were read: many are originals without an arranger, and aren't asked about again. */
	read: string[];
}

const pictureKey = (pieceId: string) => `titel-${pieceId}`;

export const titlePagesEnabled = () => !!pictureFiles();

const state = () =>
	readState(KEY, (value): TitlePages => {
		const { waiting, remarks, read } = recordIn<unknown>(value);
		return { waiting: recordIn<Prepared>(waiting), remarks: recordIn<string>(remarks), read: stringsIn(read) };
	});

const change = (edit: (state: TitlePages) => void): Promise<void> =>
	withSheetLock(async () => {
		const now = await state();
		edit(now);
		await writeState(KEY, now);
	});

const missingIn = (piece: LibraryPiece) => [...(piece.composer ? [] : ['composer']), ...(piece.sheet?.arranger ? [] : ['arranger'])];

/** The files to look at: a part prints title, composer and arranger large; the score adds its cover. */
function sources(parts: readonly Part[]): { part?: Part; score?: Part } {
	const usable = parts.filter((part) => part.mimeType === PDF && part.status === 'ok');
	const single = usable.filter((part) => part.kind !== 'partitur');
	return { part: single.find((part) => part.instruments.includes('Geige')) ?? single[0], score: usable.find((part) => part.kind === 'partitur') };
}

interface Candidate {
	piece: LibraryPiece;
	part?: string;
	score?: string;
	version: string;
	prepared?: Prepared;
}

/** Pieces without composer or arranger that have files to read them from. */
async function candidates(now: TitlePages): Promise<Candidate[]> {
	const [library, index] = await Promise.all([getLibrary(), getArchiveIndex()]);
	const modified = new Map(index.value.pieces.flatMap((piece) => piece.files.map((file) => [file.id, file.modifiedTime ?? ''])));
	const read = new Set(now.read);
	return withRow(library.pieces).flatMap((piece): Candidate[] => {
		if (read.has(piece.id) || !missingIn(piece).length) return [];
		const { part, score } = sources(piece.detail?.parts ?? []);
		const files = [part, score].filter((file) => !!file);
		if (!files.length) return [];
		const version = files.map(({ id }) => `${id}@${modified.get(id) ?? ''}`).join('|');
		const prepared = now.waiting[piece.id];
		return [{ piece, part: part?.id, score: score?.id, version, ...(prepared?.version === version ? { prepared } : {}) }];
	});
}

/** For the page: what the browser still has to draw, how many wait for an assistant, and its remarks. */
export async function titlePagesPage() {
	const now = await state();
	const [all, library] = await Promise.all([candidates(now), getLibrary()]);
	return {
		toPrepare: all.filter(({ prepared }) => !prepared).map(({ piece, part, score, version }) => ({ id: piece.id, title: piece.title, part, score, version })),
		waiting: all.filter(({ prepared }) => prepared).length,
		remarks: Object.entries(now.remarks).flatMap(([id, remark]) => {
			const piece = library.piecesById.get(id);
			return piece ? [{ id, title: piece.title, remark }] : [];
		})
	};
}

/** A piece's picture from the browser. What is wrong, else null. */
export async function saveTitlePicture(pieceId: string, version: string, image: Uint8Array): Promise<'gone' | 'bad' | null> {
	const files = pictureFiles();
	const found = (await candidates(await state())).find(({ piece }) => piece.id === pieceId);
	if (!files || !found || found.version !== version) return 'gone';
	const type = pictureType(image);
	if (!type) return 'bad';
	await files.put(pictureKey(pieceId), 'full', image, type);
	await change((now) => void (now.waiting[pieceId] = { version, bytes: image.length }));
	return null;
}

export const titlePicture = (pieceId: string) => pictureOf(pictureKey(pieceId));

/** Someone looked at a remark. */
export async function remarkDone(pieceId: string): Promise<void> {
	await change((now) => void delete now.remarks[pieceId]);
	await dropPicture(pictureKey(pieceId));
}

// ---------------------------------------------------------------- for the assistant

/** The next pieces nobody has read, each with its picture. */
export async function nextTitlePages() {
	const [all, library] = await Promise.all([state().then(candidates), getLibrary()]);
	const open = all.filter(({ prepared }) => prepared);
	const shown = firstPictures(open, ({ prepared }) => prepared!.bytes);
	const rows = withRow(library.pieces);
	const pieces = await Promise.all(
		shown.map(async ({ piece }) => ({ about: { ...pieceLine(piece, rows), missing: missingIn(piece).join(',') }, picture: await readPicture(pictureKey(piece.id)) }))
	);
	return { left: open.length - shown.length, notPrepared: all.length - open.length, pieces };
}

export interface TitleEntry {
	piece: string;
	composer?: string;
	arranger?: string;
	publisher?: string;
	subtitle?: string;
	remark?: string;
}

/** Fills what an assistant read, only in empty fields, and marks the pieces as read. */
export async function saveTitlePages(entries: TitleEntry[]) {
	const open = (await candidates(await state())).filter(({ prepared }) => prepared).map(({ piece }) => piece);
	const skipped: { piece: string; field?: string; reason: string }[] = [];
	const taken = entries.flatMap((entry) => {
		const piece = pieceNamed(open, entry.piece);
		if (typeof piece !== 'string') return [{ entry, id: piece.id }];
		skipped.push({ piece: entry.piece, reason: piece === 'no such piece' ? 'no such piece waits; call title_pages' : piece });
		return [];
	});
	// By id, as a title may be unique among the waiting pieces only.
	const names = new Map(taken.map(({ entry, id }) => [id, entry.piece]));
	const result = await fillGaps(taken.map(({ entry: { composer, arranger, publisher, subtitle }, id }) => ({ piece: id, composer, arranger, publisher, subtitle })));
	if ('problem' in result) return { problem: result.problem };
	const refused = (result.skipped ?? []).filter(({ reason }) => reason !== ALREADY);
	skipped.push(...refused.map((each) => ({ ...each, piece: names.get(each.piece) ?? each.piece })));
	// A piece whose value was refused stays open for another try.
	const again = new Set(refused.map(({ piece }) => piece));
	const done = taken.filter(({ id }) => !again.has(id));
	await change((now) => {
		for (const { entry, id } of done) {
			delete now.waiting[id];
			if (entry.remark) now.remarks[id] = entry.remark.slice(0, MAX_REMARK);
		}
		now.read = [...new Set([...now.read, ...done.map(({ id }) => id)])];
	});
	await Promise.all(done.filter(({ entry }) => !entry.remark).map(({ id }) => dropPicture(pictureKey(id))));
	return { read: done.length, filled: result.filled, ...('undo' in result ? { undo: result.undo } : {}), ...(skipped.length ? { skipped } : {}) };
}
