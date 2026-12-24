import type { RouteId } from '$app/types';
import { ALL_ON } from '#lib/features.ts';
import * as t from '#lib/i18n/texts.ts';
import type { NavContext, NavGroup, NavItem } from '#lib/nav.ts';
import { listedFor, PAGES, type NavCondition, type NavGroupKey, type NavPlace, type Page } from '#lib/pages.ts';

/**
 * The menu, built on the server from the page registry (#lib/pages.ts) and sent with the root
 * layout's data: the registry stays out of the browser's JavaScript (.github/js-budget.json).
 */

/** The menu's groups, in order; their Seiten and where each goes come from the page registry. */
const GROUPS: (Omit<NavGroup, 'items' | 'key'> & { key: NavGroupKey; signedIn?: true })[] = [
	{ key: 'musik', label: t.nav.groups.musik },
	// Wishes need someone signed in, so each +1 counts once; the profile too.
	{ key: 'mitmachen', label: t.nav.groups.mitmachen, signedIn: true },
	// The music librarian's desk: what's broken, missing or borrowed, and the archive's details.
	{ key: 'pflege', label: t.nav.groups.pflege, workspace: true, organiser: true },
	// Two short groups rather than one long one, so each one's tabs fit without scrolling on a laptop.
	{ key: 'mitglieder', label: t.nav.groups.mitglieder, workspace: true, organiser: true },
	{ key: 'verwaltung', label: t.nav.groups.verwaltung, workspace: true, organiser: true }
];

/** A parent account's own area, and nothing else. */
const PARENT_GROUP = { key: 'eltern', label: t.nav.groups.eltern } as const;

/** Each group's places, from the registry: in its order, a place's own order first. */
const PLACES = new Map<NavGroupKey, { href: RouteId; page: Page; place: NavPlace }[]>();
for (const [href, page] of Object.entries(PAGES) as [RouteId, Page][]) {
	for (const place of page.nav ?? []) PLACES.set(place.group, [...(PLACES.get(place.group) ?? []), { href, page, place }]);
}
for (const places of PLACES.values()) places.sort((a, b) => (a.place.order ?? 0) - (b.place.order ?? 0));

export function navGroups({ auth, rights, features = ALL_ON, polls = false, parent }: NavContext): NavGroup[] {
	const meets = (when: NavCondition | undefined) =>
		!when || (when === 'signedIn' ? auth === 'on' : when === 'signInOff' ? auth === 'off' : when === 'pollsForMe' ? polls : parent === 'also');
	const groups = parent === 'only' && auth === 'on' ? [PARENT_GROUP] : GROUPS;
	return groups
		.map(({ key, label, ...rest }) => ({
			key,
			label,
			...('workspace' in rest && rest.workspace ? { workspace: true } : {}),
			...('organiser' in rest && rest.organiser ? { organiser: true } : {}),
			items:
				'signedIn' in rest && rest.signedIn && auth !== 'on'
					? []
					: (PLACES.get(key) ?? [])
							.filter(({ page, place }) => meets(place.when) && listedFor(page, rights, auth, (feature) => features[feature]))
							.map(({ href, place }): NavItem => ({ href, label: place.label, icon: place.icon, ...(place.primary ? { primary: true } : {}) }))
		}))
		.filter((group) => group.items.length);
}
