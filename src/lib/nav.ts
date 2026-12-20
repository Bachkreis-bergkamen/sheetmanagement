import type { Right } from '#lib/access/access.ts';
import type { IconName } from '#lib/components/Icon.svelte';
import type { Features } from '#lib/features.ts';
import * as t from '#lib/i18n/texts.ts';
import type { NavGroupKey } from '#lib/pages.ts';

/**
 * The app's pages grouped by who uses them: what every member plays and joins in, then the
 * work some people do for everyone (looking after the sheet music, running the app). Members
 * get four places in the header and the tab bar (Übersicht, Meine Noten, Kalender, Profil)
 * and the rest under "Mehr". The organisers' work is one area of its own, "Verwaltung", in
 * the profile's place (#185): its pages aren't mixed into the members' menu.
 */

export interface NavItem {
	href: string;
	label: string;
	icon: IconName;
	/** Shown in the header and the mobile tab bar, not only in "Mehr". */
	primary?: boolean;
}

export interface NavGroup {
	key: NavGroupKey | 'bereich';
	label: string;
	items: NavItem[];
	/**
	 * A workspace: pages that belong to one job and are used one after another. Their pages
	 * show the group as tabs, and the start page shows the group as one entry.
	 */
	workspace?: boolean;
	/** Work for organisers: reached through the "Verwaltung" area, not the members' menu. */
	organiser?: boolean;
}

export interface NavContext {
	/** Sign-in mode: "off" leaves the app open and read-only. */
	auth: 'on' | 'off';
	rights: readonly Right[] | ReadonlySet<Right>;
	/** Parts of the app that are on (#134); all of them when left out. */
	features?: Features;
	/** Date polls (#95): for those who plan dates, and for those a poll is meant for. */
	polls?: boolean;
	/**
	 * A parent of young players: "only" for a parent account, which gets its own area and
	 * nothing else; "also" for a member with children, who gets the area besides the rest.
	 */
	parent?: 'only' | 'also';
}

const has = (rights: NavContext['rights'], right: Right) =>
	Array.isArray(rights) ? rights.includes(right) : (rights as ReadonlySet<Right>).has(right);

/**
 * The navigation entry for the current page: the most specific one, so "/stuecke/angaben"
 * counts as "Angaben ergänzen", not as the archive. Home only on the start page.
 */
export function currentItem(groups: NavGroup[], path: string): { group: NavGroup; item: NavItem } | undefined {
	return groups
		.flatMap((group) => group.items.filter((item) => isActive(item.href, path)).map((item) => ({ group, item })))
		.sort((a, b) => b.item.href.length - a.item.href.length)[0];
}

/** The workspace the current page belongs to, for its tabs; only with more than one page. */
export function workspaceOf(groups: NavGroup[], path: string): NavGroup | undefined {
	const group = currentItem(groups, path)?.group;
	return group?.workspace && group.items.length > 1 ? group : undefined;
}

/** The organisers' area: its hub page lists the organiser groups (#185). */
export const ORGANISER_HUB = '/verwaltung';

/** The groups of organiser work this person sees; none for members. */
export function organiserGroups(groups: NavGroup[]): NavGroup[] {
	return groups.filter((group) => group.organiser);
}

/** Whether the page belongs to the organisers' area: its hub or one of its pages. */
export function inOrganiserArea(groups: NavGroup[], path: string): boolean {
	return isActive(ORGANISER_HUB, path) || !!currentItem(groups, path)?.group.organiser;
}

/**
 * The pages shown directly in the header and the tab bar: home, the primary pages, then the
 * organisers' area for those who have one, the profile for everyone else (it's also behind
 * the avatar, so organisers don't lose it).
 */
export function primaryNav(groups: NavGroup[]): NavItem[] {
	// A parent account: its area is its start page.
	if (groups.length === 1 && groups[0].key === 'eltern') return groups[0].items;
	const organiser = organiserGroups(groups).length > 0;
	const primary = groups.flatMap((group) => group.items.filter((item) => item.primary && !(organiser && item.href === '/profil')));
	return [
		{ href: '/', label: t.nav.home, icon: 'home' },
		...primary,
		...(organiser ? [{ href: ORGANISER_HUB, label: t.nav.organise, icon: 'shield' as const }] : [])
	];
}

/**
 * The groups for the "Mehr" menu: the members' groups, and the organisers' area as one entry
 * instead of all its pages. The quick search still finds every page.
 */
export function menuGroups(groups: NavGroup[]): NavGroup[] {
	const work = organiserGroups(groups);
	return [
		...groups.filter((group) => !group.organiser),
		...(work.length
			? [{ key: 'bereich' as const, label: t.nav.organise, items: [{ href: ORGANISER_HUB, label: t.nav.organise, icon: 'shield' as const, primary: true }] }]
			: [])
	];
}

/**
 * The sections of the one settings page (#185): how the app looks and what it offers (only
 * with sign-in on, it changes everyone's app), the data, and the status. The
 * last two are open while sign-in is off; that's how a deployment is set up.
 */
export function settingsSections({ auth, rights }: Pick<NavContext, 'auth' | 'rights'>): NavItem[] {
	return [
		...(auth === 'on' && has(rights, 'mitglieder.verwalten') ? [{ href: '/einstellungen', label: t.settings.sections.orchestra, icon: 'palette' as const }] : []),
		{ href: '/einstellungen/daten', label: t.settings.sections.data, icon: 'list' as const },
		{ href: '/einstellungen/status', label: t.settings.sections.status, icon: 'activity' as const }
	];
}

/** Pages that moved, old address first; a page below the old one moves along. */
const MOVED: [from: string, to: string][] = [
	['/konzerte', '/kalender'],
	// Merged into the settings (#185).
	// The sheet is gone (#186): its set-up and the data move are one page about the data.
	['/setup/datenbank', '/einstellungen/daten'],
	['/einstellungen/tabelle/datenbank', '/einstellungen/daten'],
	['/setup', '/einstellungen/daten'],
	['/einstellungen/tabelle', '/einstellungen/daten'],
	['/status', '/einstellungen/status']
];

/**
 * Where a page that moved now lives: "/konzerte/…" became the calendar, "/kalender/…", and
 * "/setup" and "/status" are sections of the settings, so shared links and bookmarks keep
 * working. Null for every other path.
 */
export function movedPath(path: string): string | null {
	const move = MOVED.find(([from]) => path === from || path.startsWith(from + '/'));
	return move ? move[1] + path.slice(move[0].length) : null;
}

/** Whether `href` is the current page or a page below it ("/stuecke" for "/stuecke/abc"). */
export function isActive(href: string, path: string): boolean {
	return href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
}
