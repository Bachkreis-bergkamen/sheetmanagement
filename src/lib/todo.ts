import type { IconName } from '#lib/components/Icon.svelte';
import type { OpenItem } from '#lib/server/todo.ts';

/**
 * The kinds of open work in the order they're dealt with, each with its icon: the groups on
 * "Zu erledigen", and the order in which the organisers' dashboard shows the first few. The
 * rest goes under "Außerdem".
 */
export const TODO_KINDS: { key: string; icon: IconName; kinds: OpenItem['kind'][] }[] = [
	{ key: 'poll', icon: 'poll', kinds: ['poll'] },
	{ key: 'attendance', icon: 'users', kinds: ['attendance'] },
	{ key: 'report', icon: 'flag', kinds: ['report'] },
	{ key: 'request', icon: 'user', kinds: ['request'] },
	{ key: 'newcomer', icon: 'music', kinds: ['newcomer'] },
	{ key: 'loan', icon: 'loan', kinds: ['loan'] },
	{ key: 'instrument', icon: 'loan', kinds: ['instrument'] },
	{ key: 'duty', icon: 'users', kinds: ['duty'] },
	{ key: 'website', icon: 'globe', kinds: ['website'] },
	{ key: 'photo', icon: 'camera', kinds: ['photo'] },
	{ key: 'greeting', icon: 'heart', kinds: ['greeting'] },
	{ key: 'wish', icon: 'bulb', kinds: ['wish'] },
	{ key: 'other', icon: 'mail', kinds: ['scans', 'kummerAnswers', 'kummerInbox'] }
];

/** The items by kind, in that order; only the kinds with something open. */
export const groupTodo = (items: OpenItem[]) =>
	TODO_KINDS.map((group) => ({ ...group, items: items.filter((item) => group.kinds.includes(item.kind)) })).filter((group) => group.items.length);

/** How many things wait: a row may stand for several, e.g. five parts to scan. */
export const countTodo = (items: OpenItem[]) => items.reduce((sum, item) => sum + (item.count ?? 1), 0);

/**
 * The first few for the dashboard: one of each kind before a second of any, so ten reports
 * don't hide the one access request.
 */
export function firstTodo(items: OpenItem[], limit: number): OpenItem[] {
	const groups = groupTodo(items);
	const chosen = new Set<OpenItem>();
	for (let round = 0; chosen.size < limit && groups.some((group) => group.items[round]); round++)
		for (const group of groups) if (group.items[round] && chosen.size < limit) chosen.add(group.items[round]);
	return groups.flatMap((group) => group.items.filter((item) => chosen.has(item)));
}
