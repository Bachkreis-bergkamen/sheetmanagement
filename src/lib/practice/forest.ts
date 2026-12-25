import { addDays } from './practice.ts';
import { levelStart, treeStage, type TreeStage } from './tree.ts';

/**
 * The orchestra's forest (#665): the practice trees of all who planted theirs, without names, and
 * the hours they practise together until the next concert.
 */

/** With fewer trees nothing shows: what the others practise could be worked out. */
export const MIN_TREES = 3;
/** Trees drawn at most; the others are counted. */
export const MAX_SHOWN = 60;
/** The shared goal runs over the last weeks before a concert, from the day after the one before at the earliest. */
export const RUN_UP_DAYS = 84;
/** The goal, per tree and week: about ten minutes a day. */
export const HOURS_PER_WEEK = 1;

/** What the store knows of one planted tree. */
export interface Planted {
	email: string;
	/** Everything they practised, and that part of it since the run-up began, in seconds. */
	total: number;
	since: number;
}

export interface ForestTree {
	/** Only how far it has grown, never the hours. */
	level: number;
	mine: boolean;
}

export interface ForestView {
	trees: ForestTree[];
	/** Trees beyond those drawn. */
	more: number;
	/** The goal in whole hours, and how many are done; null without a concert ahead. */
	goal: { hours: number; done: number } | null;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The first day that counts towards a concert's goal; null while its run-up hasn't begun. */
export function runUpStart(concertDay: string, previous: string | undefined, today: string): string | null {
	const earliest = addDays(concertDay, -RUN_UP_DAYS);
	const after = previous ? addDays(previous, 1) : earliest;
	const start = after > earliest ? after : earliest;
	return start <= today ? start : null;
}

export const goalHours = (trees: number, start: string, concertDay: string) => trees * Math.max(1, Math.round(daysBetween(start, concertDay) / 7)) * HOURS_PER_WEEK;

/** A place in the forest that says nothing about who it is, the same on every visit. */
function place(text: string): number {
	let hash = 2166136261;
	for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
	return hash >>> 0;
}

/** The forest as a member sees it; null while there are too few trees. `mine` is always among those drawn. */
export function forestView(planted: readonly Planted[], email: string, runUp: { start: string; day: string } | null): ForestView | null {
	if (planted.length < MIN_TREES) return null;
	const spots = planted.map((tree) => ({ ...tree, mine: tree.email === email, place: place(tree.email) }));
	const drawn = spots
		.sort((a, b) => Number(b.mine) - Number(a.mine) || a.place - b.place)
		.slice(0, MAX_SHOWN)
		.sort((a, b) => a.place - b.place);
	return {
		trees: drawn.map(({ total, mine }) => ({ level: treeStage(total).level, mine })),
		more: planted.length - drawn.length,
		goal: runUp && { hours: goalHours(planted.length, runUp.start, runUp.day), done: Math.floor(planted.reduce((sum, tree) => sum + tree.since, 0) / 3600) }
	};
}

/** The stage to draw for a level: at its very start, so the picture tells no more than the level. */
export const stageOf = (level: number): TreeStage => treeStage(levelStart(level));
