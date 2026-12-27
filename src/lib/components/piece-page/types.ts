import type { PageData } from '../../../routes/stuecke/[id]/$types';

/** What a piece's page (`/stuecke/[id]`) hands to its parts. */
export type PieceData = PageData;
export type Piece = PageData['piece'];
export type Part = Piece['parts'][number];
/** The composer's portrait or the film's logo on the cover. */
export type PiecePicture = NonNullable<Awaited<PageData['banner']['picture']>>;
