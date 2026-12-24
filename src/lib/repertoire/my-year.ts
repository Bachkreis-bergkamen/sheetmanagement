import { firstPerformances, pieceKey, playedPieces, type ChronicleConcert, type ChronicleItem } from './chronicle.ts';
import { splitList } from './lists.ts';
import { totalSeconds, type PracticeDay } from '#lib/practice/practice.ts';

/**
 * "Dein Jahr" (#592): what a member's own year adds up to, from data the app
 * already has. Only ever worked out for the member themselves; nothing here is stored.
 */

export interface YearConcert<C extends ChronicleConcert = ChronicleConcert> {
	concert: C;
	/** Positions in the programme of the pieces the orchestra played for the first time. */
	debuts: number[];
}

export interface MyYear<C extends ChronicleConcert = ChronicleConcert> {
	year: number;
	/** The concerts they played, oldest first. */
	concerts: YearConcert<C>[];
	/** Different pieces in those concerts. */
	pieces: number;
	/** The ones among them the orchestra had never played before. */
	debuts: ChronicleItem[];
	/** The composer with the most different pieces; none when no single one leads. */
	topComposer?: { name: string; pieces: number };
	rehearsals: number;
	/** January to December: concerts and rehearsals per month. */
	months: { concerts: number; rehearsals: number }[];
	/** Practice time; none when there was none, or it's turned off. */
	practice?: { seconds: number; days: number; /** 0 is January. */ bestMonth: number };
}

export interface YearSource<C extends ChronicleConcert = ChronicleConcert> {
	/** Concerts the member played, each with the programme of their own orchestras. */
	played: C[];
	/** Every past concert with its whole programme, to tell what was new. */
	all: ChronicleConcert[];
	/** Days ("2026-10-24") of the rehearsals they came to. */
	rehearsals: string[];
	practice: PracticeDay[];
}

const yearOf = (day: string) => Number(day.slice(0, 4));
const monthOf = (day: string) => Number(day.slice(5, 7)) - 1;

/**
 * Whether a member was at a past date: the list ticked there counts, and where nobody took
 * one, their own yes.
 */
export const wasThere = (ticked: { present: boolean } | undefined, listTaken: boolean, saidYes: boolean) => (listTaken ? !!ticked?.present : saidYes);

/** The years there is anything to look back on, newest first. */
export function yearsOf({ played, rehearsals, practice }: Pick<YearSource, 'played' | 'rehearsals' | 'practice'>): number[] {
	const days = [...played.map((concert) => concert.dateKey), ...rehearsals, ...practice.filter((day) => day.seconds > 0).map(({ day }) => day)];
	return [...new Set(days.filter(Boolean).map(yearOf))].sort((a, b) => b - a);
}

/** The year the start page points to, from mid-December to the end of January; null the rest of the year. */
export function lookBackYear(today: string): number | null {
	const day = today.slice(5);
	if (day >= '12-15') return yearOf(today);
	return day <= '01-31' ? yearOf(today) - 1 : null;
}

/** The year to show: the one asked for, else the one just ending or ended, else the newest there is. */
export function pickYear(years: number[], asked: string | null, today: string): number | undefined {
	const wanted = Number(asked);
	if (years.includes(wanted)) return wanted;
	const current = lookBackYear(today) ?? yearOf(today);
	return years.includes(current) ? current : years[0];
}

/** The composer of the most different pieces, when one clearly leads with at least two. */
function leadingComposer(items: Iterable<{ composer?: string }>): MyYear['topComposer'] {
	const counts = new Map<string, number>();
	for (const { composer } of items) for (const name of new Set(splitList(composer ?? ''))) counts.set(name, (counts.get(name) ?? 0) + 1);
	const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
	return first && first[1] > 1 && first[1] > (second?.[1] ?? 0) ? { name: first[0], pieces: first[1] } : undefined;
}

function practiceIn(year: number, days: PracticeDay[]): MyYear['practice'] {
	const practised = days.filter(({ day, seconds }) => seconds > 0 && yearOf(day) === year);
	if (!practised.length) return undefined;
	const perMonth = Array.from({ length: 12 }, () => 0);
	for (const { day, seconds } of practised) perMonth[monthOf(day)] += seconds;
	return { seconds: totalSeconds(practised), days: new Set(practised.map(({ day }) => day)).size, bestMonth: perMonth.indexOf(Math.max(...perMonth)) };
}

export function myYear<C extends ChronicleConcert>(year: number, { played, all, rehearsals, practice }: YearSource<C>): MyYear<C> {
	const mine = played.filter((concert) => concert.dateKey && yearOf(concert.dateKey) === year).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
	const first = firstPerformances(all);
	const concerts = mine.map((concert) => ({
		concert,
		debuts: concert.program.flatMap((item, i) => (first.get(pieceKey(item)) === concert.id ? [i] : []))
	}));
	const pieces = playedPieces(mine);
	const debuts = new Map(concerts.flatMap(({ concert, debuts: at }) => at.map((i) => [pieceKey(concert.program[i]), concert.program[i]] as const)));
	const rehearsed = rehearsals.filter((day) => yearOf(day) === year);

	const months = Array.from({ length: 12 }, () => ({ concerts: 0, rehearsals: 0 }));
	// A concert known only by its year has no month.
	for (const { dateKey } of mine) if (dateKey.length >= 7) months[monthOf(dateKey)].concerts++;
	for (const day of rehearsed) months[monthOf(day)].rehearsals++;

	return {
		year,
		concerts,
		pieces: pieces.size,
		debuts: [...debuts.values()],
		topComposer: leadingComposer(pieces.values()),
		rehearsals: rehearsed.length,
		months,
		practice: practiceIn(year, practice)
	};
}
