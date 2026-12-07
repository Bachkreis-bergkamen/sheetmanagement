/**
 * Practice time ("Übezeit"): how long a member had a part of their own instrument open in
 * the app's practice viewer. Opt-in on /profil, kept per day in D1 and shown only to the member.
 */

/** One day's practice, "2026-10-24" in the orchestra's time zone. */
export interface PracticeDay {
	day: string;
	seconds: number;
}

/** How often the viewer reports, and the most one report may add. */
export const BEAT_SECONDS = 30;
export const MAX_BEAT_SECONDS = 60;
/** No touch, scroll or key for this long: the member has probably put the instrument away. */
export const IDLE_MINUTES = 20;
/**
 * After that, the viewer asks "Noch am Üben?" (#304): a touch within this many minutes counts the
 * time since the pause began too, as someone playing from one page doesn't touch the device.
 */
export const GRACE_MINUTES = 15;
/** The most one report may add for time kept on the device while offline (#304): one opening's worth. */
export const MAX_QUEUED_SECONDS = 3 * 3600;
/** One opened part counts for at most this long; opening it again starts afresh. */
export const SESSION_HOURS = 3;
/** More than this in one day is a tab left open, not practice. */
export const DAY_CAP_SECONDS = 12 * 3600;

/** What one report adds: whole seconds between 0 and the most a report may add. */
export function beatSeconds(value: unknown, max = MAX_BEAT_SECONDS): number {
	const seconds = typeof value === 'number' ? value : Number.NaN;
	return Number.isFinite(seconds) ? Math.max(0, Math.min(max, Math.round(seconds))) : 0;
}

/**
 * The tree's stages. The first tree is quick to grow (FIRST_TREE_HOURS); each later one takes a
 * little longer, slowly at first and then more steeply, but never more than MAX_TREE_HOURS. Within
 * a tree the stages sit at fixed shares of its hours: the seed, the seedling and the small tree in
 * three steps each, then the fruit tree with its milestones (buds, the first blossom, full bloom,
 * the first fruit, ripe fruit). Once complete, it moves into the member's grove and a new seed of
 * the next kind of fruit tree starts (a "prestige"). Everything follows from the total time
 * alone, so the level never goes down as the time grows.
 */
export const FIRST_TREE_HOURS = 50;
export const MAX_TREE_HOURS = 100;

/** Hours the `index`th tree (0 for the first) takes from seed to grove: 50, 52.5, 60, 72.5, 90, then 100 each. */
export const treeHours = (index: number) => Math.min(MAX_TREE_HOURS, FIRST_TREE_HOURS + 2.5 * index * index);

/** How many trees still grow longer than the one before; from this one on, each takes MAX_TREE_HOURS. */
const GROWING_TREES = Math.ceil(Math.sqrt((MAX_TREE_HOURS - FIRST_TREE_HOURS) / 2.5));

/** Hours of practice at which the `index`th tree's seed goes into the soil. */
export function treeStartHours(index: number): number {
	let hours = 0;
	for (let i = 0; i < Math.min(index, GROWING_TREES); i++) hours += treeHours(i);
	return hours + Math.max(0, index - GROWING_TREES) * MAX_TREE_HOURS;
}

export type TreeKind = 'seed' | 'seedling' | 'sapling' | 'tree';
/** What the fruit tree's crown carries besides leaves, from the first buds to ripe fruit. */
export type Crown = 'leaves' | 'buds' | 'blossom' | 'blossoms' | 'bloom' | 'fruitlet' | 'fruit' | 'ripe';

/** Every stage of one tree, and the share of the tree's hours at which it starts (0.62 of 50 h: the first blossom at 31 h). */
const CYCLE: { kind: TreeKind; step: number; crown: Crown; share: number }[] = [
	{ kind: 'seed', step: 0, crown: 'leaves', share: 0 },
	{ kind: 'seed', step: 1, crown: 'leaves', share: 0.04 },
	{ kind: 'seed', step: 2, crown: 'leaves', share: 0.08 },
	{ kind: 'seedling', step: 0, crown: 'leaves', share: 0.12 },
	{ kind: 'seedling', step: 1, crown: 'leaves', share: 0.17 },
	{ kind: 'seedling', step: 2, crown: 'leaves', share: 0.22 },
	{ kind: 'sapling', step: 0, crown: 'leaves', share: 0.27 },
	{ kind: 'sapling', step: 1, crown: 'leaves', share: 0.32 },
	{ kind: 'sapling', step: 2, crown: 'leaves', share: 0.38 },
	{ kind: 'tree', step: 0, crown: 'leaves', share: 0.44 },
	{ kind: 'tree', step: 0, crown: 'leaves', share: 0.5 },
	{ kind: 'tree', step: 0, crown: 'buds', share: 0.56 },
	{ kind: 'tree', step: 0, crown: 'blossom', share: 0.62 },
	{ kind: 'tree', step: 0, crown: 'blossoms', share: 0.68 },
	{ kind: 'tree', step: 0, crown: 'bloom', share: 0.74 },
	{ kind: 'tree', step: 0, crown: 'fruitlet', share: 0.8 },
	{ kind: 'tree', step: 0, crown: 'fruit', share: 0.86 },
	{ kind: 'tree', step: 0, crown: 'ripe', share: 0.92 },
	{ kind: 'tree', step: 0, crown: 'ripe', share: 0.96 }
];
/** Levels in one tree's life. */
export const CYCLE_LEVELS = CYCLE.length;
const EARLY_LEVELS = CYCLE.findIndex((stage) => stage.kind === 'tree');
/** The fruit tree's stages; at the last it is complete, and with the next it moves into the grove. */
export const FULL_GROWN_AGE = CYCLE_LEVELS - EARLY_LEVELS;
/** The kinds of fruit tree, one after the other; after the last the first comes again. */
export const SPECIES = ['apple', 'cherry', 'pear', 'plum', 'quince', 'walnut'] as const;
export type Species = (typeof SPECIES)[number];

export interface TreeStage {
	kind: TreeKind;
	/** Counts every stage over all trees: 0 to 8 for the seed, seedling and small tree, 9 to 18 the fruit tree, then the next tree. */
	level: number;
	/** The step within the seed, the seedling or the small tree: 0, 1 or 2; 0 for the fruit tree. */
	step: number;
	/** For the fruit tree: 1 to FULL_GROWN_AGE, how far it has grown; 0 before. */
	age: number;
	/** The fruit tree's last stage: with the next, the next tree's seed, it moves into the grove. */
	complete: boolean;
	crown: Crown;
	/** How many trees are complete before this one (0 for the first), and this tree's kind. */
	grove: number;
	species: Species;
	/** Where this stage started and the next one starts, in seconds. */
	from: number;
	next: number;
	/** 0 to 1 on the way to the next stage. */
	progress: number;
}

/** The kind of the tree that completes as the `index`th (0 for the first). */
export const speciesOf = (index: number): Species => SPECIES[index % SPECIES.length];

/** Seconds of practice at which a level starts, on whole minutes. */
export function levelStart(level: number): number {
	if (level <= 0) return 0;
	const tree = Math.floor(level / CYCLE_LEVELS);
	const hours = treeStartHours(tree) + CYCLE[level % CYCLE_LEVELS].share * treeHours(tree);
	return Math.round(hours * 60) * 60;
}

export function treeStage(seconds: number): TreeStage {
	const total = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
	// The grove straight from the hours once every tree takes MAX_TREE_HOURS, then set right on whole minutes.
	const late = treeStartHours(GROWING_TREES);
	let grove = total < late * 3600 ? 0 : GROWING_TREES + Math.floor((total / 3600 - late) / MAX_TREE_HOURS);
	while (grove > 0 && levelStart(grove * CYCLE_LEVELS) > total) grove--;
	while (levelStart((grove + 1) * CYCLE_LEVELS) <= total) grove++;
	let within = 0;
	while (within + 1 < CYCLE_LEVELS && levelStart(grove * CYCLE_LEVELS + within + 1) <= total) within++;
	const level = grove * CYCLE_LEVELS + within;
	const from = levelStart(level);
	const next = levelStart(level + 1);
	const { kind, step, crown } = CYCLE[within];
	const age = Math.max(0, within - EARLY_LEVELS + 1);
	return { kind, level, step, age, complete: age >= FULL_GROWN_AGE, crown, grove, species: speciesOf(grove), from, next, progress: (total - from) / (next - from) };
}

/** Days as "YYYY-MM-DD", counted in UTC so no time zone or summer time shifts them. */
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(day: string, days: number): string {
	const date = toDate(day);
	date.setUTCDate(date.getUTCDate() + days);
	return toDay(date);
}

/** The Monday of the day's week. */
export function weekStart(day: string): string {
	return addDays(day, -((toDate(day).getUTCDay() + 6) % 7));
}

export interface Period {
	/** The first day, "2026-10-19"; a month's is its 1st. */
	start: string;
	days: PracticeDay[];
	total: number;
}

function period(byDay: Map<string, number>, start: string, length: number): Period {
	const days = Array.from({ length }, (_, i) => {
		const day = addDays(start, i);
		return { day, seconds: byDay.get(day) ?? 0 };
	});
	return { start, days, total: days.reduce((sum, day) => sum + day.seconds, 0) };
}

const indexed = (days: PracticeDay[]) => {
	const byDay = new Map<string, number>();
	for (const { day, seconds } of days) byDay.set(day, (byDay.get(day) ?? 0) + seconds);
	return byDay;
};

/** Monday to Sunday of the week `offset` weeks before (negative) or after the one with `today`. */
export function practiceWeek(days: PracticeDay[], today: string, offset = 0): Period {
	return period(indexed(days), addDays(weekStart(today), offset * 7), 7);
}

/** Every day of the month `offset` months before or after today's. */
export function practiceMonth(days: PracticeDay[], today: string, offset = 0): Period {
	const first = toDate(`${today.slice(0, 7)}-01`);
	first.setUTCMonth(first.getUTCMonth() + offset);
	const start = toDay(first);
	const after = new Date(first);
	after.setUTCMonth(after.getUTCMonth() + 1);
	return period(indexed(days), start, Math.round((after.getTime() - first.getTime()) / 86_400_000));
}

export const totalSeconds = (days: PracticeDay[]) => days.reduce((sum, day) => sum + day.seconds, 0);

/**
 * Counts the time a part is open in front of the member: only while the page is visible, not
 * after IDLE_MINUTES without a touch, scroll or key, and at most SESSION_HOURS per opening.
 * Time while paused is held for GRACE_MINUTES: a touch within that counts it after all (#304).
 * Times are in milliseconds; tick() runs every few seconds, and a long gap between ticks (the
 * device slept) adds nothing.
 */
export class PracticeClock {
	counted = 0;
	private pending = 0;
	/** Visible time since the pause began, counted if the member comes back within the grace. */
	private held = 0;
	private lastTick: number;
	private lastActivity: number;

	constructor(
		now: number,
		private readonly tickMs = 5000
	) {
		this.lastTick = now;
		this.lastActivity = now;
	}

	activity(now: number) {
		if (this.held && this.inGrace(now)) this.add(this.held);
		this.held = 0;
		this.lastActivity = now;
	}

	/** Paused, but a touch now still counts the pause. */
	inGrace(now: number): boolean {
		return this.idle(now) && now - this.lastActivity < (IDLE_MINUTES + GRACE_MINUTES) * 60_000;
	}

	idle(now: number): boolean {
		return now - this.lastActivity >= IDLE_MINUTES * 60_000;
	}

	full(): boolean {
		return this.counted >= SESSION_HOURS * 3600_000;
	}

	tick(now: number, visible: boolean) {
		const gap = now - this.lastTick;
		this.lastTick = now;
		if (!visible || this.full() || gap <= 0 || gap > this.tickMs * 3) return;
		if (!this.idle(now)) this.add(gap);
		else if (this.inGrace(now)) this.held += gap;
		else this.held = 0;
	}

	private add(ms: number) {
		const add = Math.min(ms, SESSION_HOURS * 3600_000 - this.counted);
		this.counted += add;
		this.pending += add;
	}

	/** The whole seconds counted since the last call, at most what one report may add; the rest stays for the next. */
	take(): number {
		const seconds = Math.min(MAX_BEAT_SECONDS, Math.floor(this.pending / 1000));
		this.pending -= seconds * 1000;
		return seconds;
	}
}
