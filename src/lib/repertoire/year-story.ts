import type { ChronicleConcert } from './chronicle.ts';
import type { MyYear } from './my-year.ts';

/** "Dein Jahr" as a story: one thing per screen, only those the year has something to say about. */

export type YearSlide =
	| { kind: 'start' }
	| { kind: 'concerts'; count: number; titles: string[] }
	| { kind: 'rehearsals'; count: number; months: number[]; /** 0 is January; none when no month leads. */ busiest?: number }
	| { kind: 'pieces'; count: number; composer?: { name: string; pieces: number } }
	| { kind: 'debuts'; titles: string[] }
	| { kind: 'practice'; seconds: number; days: number }
	| { kind: 'end' };

/** More names than this don't fit on a phone. */
export const MAX_TITLES = 6;

/** The one month with the most rehearsals. */
function leading(months: number[]): number | undefined {
	const most = Math.max(...months);
	return months.filter((n) => n === most).length === 1 ? months.indexOf(most) : undefined;
}

/** The screens in order; none for a year with nothing but practice time, which has no picture to share. */
export function yearStory<C extends ChronicleConcert & { title: string }>(look: MyYear<C>): YearSlide[] {
	if (!look.concerts.length && !look.rehearsals) return [];
	const months = look.months.map((month) => month.rehearsals);
	const slides: YearSlide[] = [{ kind: 'start' }];
	if (look.concerts.length) slides.push({ kind: 'concerts', count: look.concerts.length, titles: look.concerts.slice(0, MAX_TITLES).map(({ concert }) => concert.title) });
	if (look.rehearsals) slides.push({ kind: 'rehearsals', count: look.rehearsals, months, busiest: leading(months) });
	if (look.pieces) slides.push({ kind: 'pieces', count: look.pieces, composer: look.topComposer });
	if (look.debuts.length) slides.push({ kind: 'debuts', titles: look.debuts.slice(0, MAX_TITLES).map((item) => item.title) });
	if (look.practice) slides.push({ kind: 'practice', seconds: look.practice.seconds, days: look.practice.days });
	slides.push({ kind: 'end' });
	return slides;
}
