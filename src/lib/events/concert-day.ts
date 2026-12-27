import type { DateInfo } from './date-info.ts';
import { dateFormat } from './format.ts';

/**
 * The day of a concert on the start page: its stations in order (setting up, the last rehearsal,
 * being there, the concert, its end) and which one comes next. Times are clock times in the
 * orchestra's time zone, as minutes since midnight, so the browser can count down without a server.
 */

export type StationKind = 'duty' | 'rehearsal' | 'arrive' | 'start' | 'end';

export interface Station {
	kind: StationKind;
	/** Minutes since midnight. */
	at: number;
	/** "16:15" */
	time: string;
	/** The duty's or the rehearsal's name; the others are named by their kind. */
	name?: string;
	/** Where to meet, or how long a duty lasts. */
	detail?: string;
	href?: string;
}

interface Timed {
	start: string;
	end: string;
	allDay: boolean;
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** "18:00" of a moment, in the orchestra's time zone. */
export const clockTime = (moment: Date, timeZone: string) => dateFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(moment);

/** The minute of the day it is now, in the orchestra's time zone. */
export const minuteOfDay = (moment: Date, timeZone: string) => minutesOf(clockTime(moment, timeZone));

/** Two stations at the same time stand in the order one goes through them. */
const ORDER: StationKind[] = ['duty', 'arrive', 'rehearsal', 'start', 'end'];

export function stationsOf(
	concert: Timed,
	{ info, rehearsals = [], duties = [] }: { info?: DateInfo; rehearsals?: (Timed & { name: string; href: string })[]; duties?: { task: string; from?: string; to?: string; href: string }[] },
	timeZone: string
): Station[] {
	const at = (iso: string) => clockTime(new Date(iso), timeZone);
	const station = (kind: StationKind, time: string, more: Partial<Station> = {}): Station => ({ kind, time, at: minutesOf(time), ...more });
	const stations = [
		// A job without a time has no place on the clock; it stays on the date's own page.
		...duties.flatMap((duty) => (duty.from ? [station('duty', duty.from, { name: duty.task, href: duty.href, ...(duty.to ? { detail: `${duty.from}–${duty.to}` } : {}) })] : [])),
		...rehearsals.filter((date) => !date.allDay).map((date) => station('rehearsal', at(date.start), { name: date.name, href: date.href })),
		...(info?.arrive ? [station('arrive', info.arrive, info.meet ? { detail: info.meet } : {})] : [])
	];
	if (!concert.allDay) {
		const start = station('start', at(concert.start));
		const end = station('end', at(concert.end));
		stations.push(start);
		// One that ends after midnight, or has no end of its own, just ends.
		if (end.at > start.at) stations.push(end);
	}
	return stations.sort((a, b) => a.at - b.at || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Where the day stands at this minute: the next station and the minutes until then, and whether the concert is on. */
export function standing(stations: Station[], minute: number): { next: number; left: number; playing: boolean } {
	const next = stations.findIndex((station) => station.at > minute);
	const start = stations.find((station) => station.kind === 'start');
	const end = stations.find((station) => station.kind === 'end');
	return {
		// All behind: one past the last.
		next: next < 0 ? stations.length : next,
		left: next < 0 ? 0 : stations[next].at - minute,
		playing: !!start && start.at <= minute && (!end || minute < end.at)
	};
}

/** What to pack, from the free text under "Mitbringen": "Notenständer, etwas zu trinken" is two things. */
export function packingList(info: DateInfo | undefined): string[] {
	const items = (info?.bring ?? '').split(/[,;\n]+/).map((item) => item.trim());
	return [...new Set(items.filter(Boolean))];
}
