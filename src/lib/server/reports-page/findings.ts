import { config } from '#lib/config/index.ts';
import { hintKind } from '#lib/feedback/feedback.ts';
import * as t from '#lib/i18n/texts.ts';
import { placeholderName } from '#lib/music/naming.ts';
import { fileWords } from '#lib/music/instrument-label.ts';
import { fileUrl, folderUrl } from '#lib/server/catalog.ts';
import { getPartHints } from '#lib/server/part-checks.ts';
import { getArchiveIndex } from '#lib/server/archive-index.ts';
import type { Library } from '#lib/server/library.ts';

/** What the archive knows about a report: the page check's own findings, and the placeholder a missing part would get. */

/** The page check's hints (#93) as possible reports; none when the check can't be read. */
export async function foundByCheck(library: Library) {
	const catalog = library.catalog;
	if (!catalog.ok) return [];
	const check = await getArchiveIndex()
		.then(({ value }) => getPartHints(catalog.catalog, value))
		.catch((cause) => (console.error('Reading the part check failed:', cause), undefined));
	if (!check) return [];
	if (foundMemo?.library === library && foundMemo.hints === check.hints) return foundMemo.found;
	const found = foundHints(library, check.hints);
	foundMemo = { library, hints: check.hints, found };
	return found;
}

function foundHints(library: Library, hints: Awaited<ReturnType<typeof getPartHints>>['hints']) {
	return library.pieces.flatMap((piece) =>
		(piece.detail?.parts ?? []).flatMap((part) => {
			const hint = hints.get(part.id);
			if (!hint) return [];
			const kind = hintKind(hint.problem);
			return [
				{
					fileId: part.id,
					pieceId: piece.id,
					pieceName: piece.title,
					part: part.label,
					kind,
					url: fileUrl(part.id, part.mimeType),
					comment: hint.problem === 'empty' ? t.gaps.hint.empty : t.gaps.hint.incomplete(hint.pages, hint.usual),
					task: t.reports.taskFor[kind]
				}
			];
		})
	);
}

/** The hints per part, reused while the library and the checks stay the same (Error 1102). */
let foundMemo: { library: Library; hints: unknown; found: ReturnType<typeof foundHints> } | undefined;

/** Name and folder of the placeholder for a missing part, per the naming convention. */
export function placeholderFor(library: Library, pieceId: string, part: string) {
	const detail = library.piecesById.get(pieceId)?.detail;
	if (!detail) return undefined;
	const files = detail.parts.filter((p) => p.section === '').map(({ id, fileName, mimeType }) => ({ id, name: fileName, mimeType }));
	return {
		// The report names the part as the app shows it; the file uses the convention's words.
		name: placeholderName(files, detail.title, fileWords(part), config.naming, detail),
		folderId: detail.id,
		folderUrl: folderUrl(detail.id),
		// Someone made it already, e.g. by hand: then there's nothing to create.
		exists: detail.parts.some((p) => p.status === 'missing' && p.label === part)
	};
}
