import type { AlbumSnapshot } from './album.ts';

/**
 * "Wie war's?" (#617): in the days after a concert or trip, while the pictures are still on the
 * phones, the start page asks those who were there for photos and impressions.
 */

/** This many days after the last day of a concert or trip. */
export const RECALL_DAYS = 14;

/** localStorage: the album whose card was dismissed. Only the newest one is ever asked about, so one key is enough. */
export const RECALL_KEY = 'album-recall-dismissed';

export type RecallDate = Pick<AlbumSnapshot, 'album' | 'title'> & {
	/** The last day of it, "2026-11-14". */
	day: string;
};

/** Whether `day` is over and at most RECALL_DAYS before `today`; the day itself counts, for the evening after a concert. */
export function isRecent(day: string, today: string): boolean {
	const days = (Date.parse(today) - Date.parse(day)) / 86_400_000;
	return days >= 0 && days <= RECALL_DAYS;
}

/** The one to ask about: the latest. */
export const newestRecall = <T extends RecallDate>(dates: T[]): T | undefined =>
	dates.reduce<T | undefined>((newest, date) => (!newest || date.day > newest.day ? date : newest), undefined);
