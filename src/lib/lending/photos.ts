import { parseDay } from '#lib/access/access.ts';

/**
 * Photos of an instrument the orchestra lends out (#296): how it looked at a handover or a
 * return, so nobody has to argue later about a scratch. The images are in R2 like the album's.
 */
export interface InstrumentPhoto {
	id: string;
	instrumentId: string;
	/** "2027-01-15" */
	day: string;
	/** "Kratzer an der Zarge, vor der Ausgabe" */
	note?: string;
	width: number;
	height: number;
	/** Both sizes together, for the storage budget. */
	bytes: number;
	/** Who added it. */
	by: string;
	createdAt: string;
}

export type NewInstrumentPhoto = Omit<InstrumentPhoto, 'id' | 'createdAt'>;

export const INSTRUMENT_PHOTOS_PER_UPLOAD = 6;
/** Per instrument; old ones make room by hand. */
export const INSTRUMENT_PHOTOS_MAX = 40;
export const PHOTO_NOTE_MAX = 200;

/** The day and the note of the form; today without a day, a day to come is refused. */
export function photoFromForm(data: FormData, today: string): { day: string; note?: string } | { problem: 'bad-date' } {
	const text = String(data.get('day') ?? '').trim();
	const day = text ? parseDay(text) : today;
	if (!day || day > today) return { problem: 'bad-date' };
	const note = String(data.get('note') ?? '').trim().slice(0, PHOTO_NOTE_MAX);
	return { day, ...(note ? { note } : {}) };
}
