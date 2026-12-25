/**
 * The profile's areas, each a page of its own under /profil (#625): the profile itself is a short
 * list of them with their current state, like the settings of a phone.
 */
export const AREAS = ['angaben', 'dienste', 'leihinstrumente', 'fotos', 'hinweise', 'ansicht', 'daten', 'anmeldung'] as const;
export type Area = (typeof AREAS)[number];

/** What the areas need to know of the profile's data (server/profile-page/view.ts). */
export interface AreaData {
	member: object | null;
	duties?: unknown[];
	lent?: unknown[];
	photos?: object | null;
	push?: object | null;
	mail?: object | null;
	feed?: object | null;
}

/** The areas this account has; duties and lent instruments only while there are any. */
export function areasOf(data: AreaData): Area[] {
	const shown: Record<Area, boolean> = {
		angaben: !!data.member,
		dienste: !!data.duties?.length,
		leihinstrumente: !!data.lent?.length,
		fotos: !!data.photos,
		hinweise: !!(data.push || data.mail || data.feed),
		ansicht: true,
		daten: true,
		anmeldung: !!data.member
	};
	return AREAS.filter((area) => shown[area]);
}

/**
 * Where the sections of the former one long page are now, so links in mails and bookmarks
 * (/profil#email) still arrive. "konten" is still on the profile itself.
 */
const MOVED: Record<string, string> = {
	'ueber-dich': '/profil/angaben',
	dienste: '/profil/dienste',
	leihinstrumente: '/profil/leihinstrumente',
	fotos: '/profil/fotos',
	hinweise: '/profil/hinweise',
	benachrichtigungen: '/profil/hinweise#benachrichtigungen',
	email: '/profil/hinweise#email',
	kalender: '/profil/hinweise#kalender',
	app: '/profil/ansicht',
	daten: '/ueben/zeit',
	probenzeit: '/ueben/zeit',
	anmeldung: '/profil/anmeldung',
	passwort: '/profil/anmeldung#passwort',
	zugangslink: '/profil/anmeldung#zugangslink',
	apps: '/profil/anmeldung#apps'
};

/** The page an old address like /profil#email leads to; undefined for any other. */
export const movedTo = (hash: string): string | undefined => {
	const id = hash.replace(/^#/, '');
	return Object.hasOwn(MOVED, id) ? MOVED[id] : undefined;
};
