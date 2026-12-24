import type { PageData } from '../../../routes/stuecke/[id]/$types';

/** What a piece's page (`/stuecke/[id]`) hands to its parts. */
export type PieceData = PageData;
export type Piece = PageData['piece'];
export type Part = Piece['parts'][number];
