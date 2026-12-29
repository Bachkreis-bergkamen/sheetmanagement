import type { RouteId } from '$app/types';
import type { Right } from '#lib/access/access.ts';
import type { IconName } from '#lib/components/Icon.svelte';
import * as t from '#lib/i18n/texts.ts';
import { organiserGroups } from '#lib/nav.ts';
import { listedFor, pageOf } from '#lib/pages.ts';
import { randomStart } from '#lib/practice/random-address.ts';
import { features, isOn } from './env.ts';
import { mailReady } from './mail/index.ts';
import { navGroups } from './nav-groups.ts';
import { nextDates } from './organise.ts';
import { vapidKeys } from './push/index.ts';

/**
 * What the quick search (Ctrl+K) finds besides the menu's pages, pieces and concerts: the pages
 * the menu leaves out, what sits inside a page (the password on the profile), and the organisers'
 * tools for the next dates. Sent with the search's index, so it stays out of the browser's
 * JavaScript. A new Seite without a menu entry belongs here: the test asks for it.
 */
export interface Feature {
	href: string;
	title: string;
	/** Where it is, when the title alone doesn't say. */
	sub?: string;
	icon: IconName;
	/** Other words people look for it with. */
	words?: string;
}

interface Entry extends Omit<Feature, 'words'> {
	key: keyof typeof t.finder.words;
	/** The Seite whose rights and features decide who finds it. */
	route: RouteId;
	/** Needs more than its Seite does. */
	right?: Right;
	/** Also with sign-in off; everything else belongs to a signed-in member. */
	open?: true;
	when?: () => boolean | Promise<boolean>;
}

const profile = (key: Entry['key'], hash: string, title: string, icon: IconName, when?: Entry['when']): Entry => ({ key, href: `/profil#${hash}`, route: '/profil', title, sub: t.nav.profile, icon, when });

export const ENTRIES: Entry[] = [
	{ key: 'random', href: randomStart(), route: '/ueben/zufall', title: t.randomPiece.start, icon: 'dice' },
	{ key: 'ownScores', href: '/ueben/eigene', route: '/ueben/eigene', title: t.ownScores.title, icon: 'file' },
	// In the practice viewer of every part: "Meine Noten" is the way there.
	{ key: 'practiceTools', href: '/meine-noten', route: '/meine-noten', title: t.finder.titles.practiceTools, sub: t.finder.inParts, icon: 'gauge' },
	{ key: 'answerDates', href: '/kalender/antworten', route: '/kalender/antworten', title: t.signups.many.title, icon: 'check' },
	{ key: 'sectional', href: '/termine/stimmprobe', route: '/termine/stimmprobe', title: t.sectionals.title, icon: 'users' },
	{ key: 'scanWish', href: '/scan-wunsch', route: '/scan-wunsch', title: t.scanWish.title, icon: 'file' },
	{ key: 'yourYear', href: '/rueckblick', route: '/rueckblick', title: t.myYear.profileTitle, icon: 'sparkle' },
	{ key: 'addPhotos', href: '/fotos/neu', route: '/fotos/neu', title: t.album.add, icon: 'camera' },
	{ key: 'idea', href: '/wuensche?art=funktion', route: '/wuensche', title: t.finder.titles.idea, icon: 'bulb' },
	{ key: 'todo', href: '/zu-erledigen', route: '/zu-erledigen', title: t.todo.title, icon: 'list' },
	{ key: 'install', href: '/install', route: '/install', title: t.install.pageTitle, icon: 'download', open: true },
	profile('instrument', 'ueber-dich', t.finder.titles.instrument, 'music'),
	profile('notifications', 'benachrichtigungen', t.push.title, 'bell', () => !!vapidKeys()),
	profile('mail', 'email', t.email.profileTitle, 'mail', () => mailReady()),
	profile('feed', 'kalender', t.feed.title, 'calendar', () => isOn('calendarFeed')),
	profile('photoConsent', 'fotos', t.nav.photos, 'camera'),
	profile('look', 'app', t.finder.titles.look, 'sun'),
	profile('tour', 'app', t.tour.label, 'sparkle'),
	{ key: 'practiceTime', href: '/ueben/zeit', route: '/ueben/zeit', title: t.practice.title, icon: 'clock' },
	{ key: 'buddies', href: '/patenschaften', route: '/patenschaften', title: t.buddies.title, icon: 'users' },
	{ key: 'forest', href: '/ueben/wald', route: '/ueben/wald', title: t.forest.title, icon: 'users' },
	{ key: 'myData', href: '/profil/daten', route: '/profil/[area]', title: t.myData.title, sub: t.nav.profile, icon: 'download' },
	profile('password', 'passwort', t.password.profileTitle, 'lock'),
	profile('accessLink', 'zugangslink', t.ownLink.title, 'link'),
	{ key: 'everywhere', href: '/profil/anmeldung#ueberall', route: '/profil/[area]', title: t.everywhere.title, sub: t.nav.profile, icon: 'logout' },
	profile('signOut', 'konten', t.finder.titles.signOut, 'logout'),
	profile('apps', 'apps', t.mcp.profile.title, 'sparkle', () => isOn('mcp')),
	{ key: 'addDate', href: '/kalender?neu#termin', route: '/kalender', right: 'termine.planen', title: t.organise.shortcut.date, icon: 'plus' },
	{ key: 'approvePhotos', href: '/fotos/freigabe', route: '/fotos/freigabe', title: t.album.approval.title, icon: 'camera' },
	{ key: 'invite', href: '/admin?einladen#einladen', route: '/admin', title: t.organise.shortcut.invite, icon: 'link' },
	{ key: 'approveStories', href: '/fotos/geschichten', route: '/fotos/geschichten', title: t.stories.title, icon: 'camera' },
	{ key: 'newcomers', href: '/admin/mitspielen', route: '/admin/mitspielen', title: t.newcomers.title, icon: 'music' },
	{ key: 'newPiece', href: '/stuecke/neu', route: '/stuecke/neu', title: t.newPiece.title, icon: 'plus' },
	{ key: 'detailReview', href: '/stuecke/angaben/pruefen', route: '/stuecke/angaben/pruefen', title: t.detailReview.title, icon: 'sparkle' },
	{ key: 'titlePages', href: '/stuecke/angaben/titelseiten', route: '/stuecke/angaben/titelseiten', title: t.titlePages.title, icon: 'sparkle' },
	{ key: 'partSplits', href: '/stuecke/aufteilen', route: '/stuecke/aufteilen', title: t.partSplits.title, icon: 'music' },
	{ key: 'composerTidy', href: '/stuecke/komponisten', route: '/stuecke/komponisten', title: t.composerTidy.title, icon: 'music' },
	{ key: 'orchestraSwitch', href: '/admin/orchesterwechsel', route: '/admin/orchesterwechsel', title: t.orchestraSwitch.title, icon: 'users' },
	{ key: 'seasonReport', href: '/chronik/saison', route: '/chronik/saison', title: t.season.title, icon: 'chart' },
	{ key: 'orchestraFeatures', href: '/einstellungen#features', route: '/einstellungen', title: t.finder.titles.orchestraFeatures, sub: t.nav.settings, icon: 'sliders' },
	{ key: 'data', href: '/einstellungen/daten', route: '/einstellungen/daten', title: t.finder.titles.data, sub: t.nav.settings, icon: 'table', open: true },
	{ key: 'status', href: '/einstellungen/status', route: '/einstellungen/status', title: t.finder.titles.status, sub: t.nav.settings, icon: 'activity', open: true },
	{ key: 'privacy', href: '/datenschutz', route: '/datenschutz', title: t.legalPage.links.privacy, icon: 'shield', open: true },
	{ key: 'terms', href: '/nutzungsbedingungen', route: '/nutzungsbedingungen', title: t.legalPage.links.terms, icon: 'file', open: true }
];

export async function searchFeatures(locals: App.Locals): Promise<Feature[]> {
	const { access, auth } = locals;
	// All rights, as the menu goes by them (#305).
	const rights = access.everywhere ?? access.rights;
	const allowed = await Promise.all(
		ENTRIES.map(async (entry) => {
			if (auth !== 'on' && !entry.open) return null;
			if (!listedFor(pageOf(entry.route)!, rights, auth, isOn) || (entry.right && !rights.has(entry.right))) return null;
			if (entry.when && !(await entry.when())) return null;
			const { href, title, sub, icon } = entry;
			return { href, title, sub, icon, words: t.finder.words[entry.key] };
		})
	);
	const found: Feature[] = allowed.filter((feature) => feature !== null);
	if (!organiserGroups(navGroups({ auth, rights, features: features() })).length) return found;
	return [...found, { href: '/verwaltung', title: t.organise.title, icon: 'shield', words: t.finder.words.organise }, ...(await toolsOfNextDates(locals))];
}

/** The programme, seating plan and the like of the next rehearsal and concert, as on "Verwaltung". */
async function toolsOfNextDates(locals: App.Locals): Promise<Feature[]> {
	if (locals.auth !== 'on') return [];
	const dates = await nextDates(locals).catch((cause) => {
		console.error('Reading the next dates for the quick search failed:', cause);
		return null;
	});
	const tools = (dates ?? []).flatMap(({ event, tools }) => tools.map((tool): Feature => ({ href: tool.href, title: tool.label, sub: event.displayTitle, icon: tool.icon })));
	// A rehearsal's plan is its concert's: once is enough.
	return tools.filter((tool, i) => tools.findIndex((other) => other.href === tool.href) === i);
}
