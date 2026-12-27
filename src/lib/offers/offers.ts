/**
 * Parts members upload themselves when the archive lacks one: a PDF, or photos the browser turned
 * into one (pages-pdf.ts). Nobody but its sender and those who look after the archive sees it
 * until one of them has confirmed it; only then does it go into the piece's folder in Drive.
 */

/** A scanned part is a few MB. More than this is a whole score, or photos nobody made smaller. */
export const OFFER_MAX_BYTES = 20 * 1024 * 1024;
export const OFFER_MAX_PAGES = 40;
/** How many of one member's can wait at a time. */
export const OFFERS_WAITING = 15;
/** Uploads per member and hour. */
export const OFFERS_PER_HOUR = 30;
/** How long the record of a decided one is kept, so its sender sees what became of it. */
export const OFFER_KEEP_DAYS = 180;

export type OfferStatus = 'waiting' | 'accepted' | 'declined';

export interface Offer {
	id: string;
	pieceId: string;
	pieceName: string;
	/** As the app names parts: "Flöte I". */
	part: string;
	email: string;
	comment: string;
	bytes: number;
	status: OfferStatus;
	/** Why it was declined. */
	note: string;
	createdAt: string;
}

export const OFFERS_URL = '/api/stimmen/hochgeladen';
export const offerUrl = (id: string) => `${OFFERS_URL}/${encodeURIComponent(id)}`;

/** Whether the bytes are a PDF, whatever the browser called them; some scanners write a little before the header. */
export function isPdf(bytes: Uint8Array): boolean {
	return String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-');
}
