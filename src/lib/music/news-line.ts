import * as t from '#lib/i18n/texts.ts';
import type { PieceNews } from './recent.ts';

/** "Neu: Horn in F, Pauke und 3 weitere", the member's own parts first; a new piece or movement as one. */
export function newsLine(news: PieceNews): string {
	if (news.newPiece) return t.pieces.newPiece(news.parts.length);
	if (news.section) return t.pieces.newSection(news.section, news.parts.length);
	const labels = [...news.parts].sort((a, b) => Number(b.mine) - Number(a.mine)).map((part) => part.label);
	return t.pieces.newPartsLine(labels.slice(0, 3).join(', '), Math.max(0, labels.length - 3));
}
