import type { RouteId } from '$app/types';
import type { Access, Right } from '#lib/access/access.ts';
import type { IconName } from '#lib/components/Icon.svelte';
import type { Feature } from '#lib/features.ts';
import * as t from '#lib/i18n/texts.ts';

/**
 * Every Seite and endpoint of the app, by SvelteKit's route id: which feature it belongs to,
 * who may open it, who sees it listed, and where the menu shows it (docs/adr/0001). `handle`
 * enforces it for every request, so a route checks only what depends on the record at hand
 * (only a poll's planner may close it). The menu, the page list for apps, the public and
 * parent paths and the feature of a path are read from here too.
 *
 * The order is the menu's order within each of its groups.
 */
export interface Page {
	/** The parts of the app it belongs to (#134): while one is off, it answers 404. */
	feature?: Feature | readonly Feature[];
	/** Any of these opens it; without, every member may. */
	rights?: readonly Right[];
	/** While sign-in is off (setting a deployment up), the rights aren't needed. */
	signInOff?: 'open';
	/** Listed in the menu and for apps only to those with one of these; the Seite itself is open to more and decides there. */
	shownTo?: readonly Right[];
	/** Open without signing in. */
	public?: true;
	/** Parent accounts may open it ('open'); 'only' also lists it only for those with children. */
	parents?: 'open' | 'only';
	/** Apps can't open it at all: signing in, passwords, access links and app connections stay in the browser. */
	apps?: false;
	/** Form actions apps can't send, though they may read the Seite. */
	closedToApps?: readonly string[];
	/** A +server.ts route, not a Seite: refusals are a plain status, not the error page. */
	endpoint?: true;
	/** Where the menu shows it. */
	nav?: readonly NavPlace[];
}

export type NavGroupKey = 'musik' | 'mitmachen' | 'pflege' | 'mitglieder' | 'verwaltung' | 'eltern';

/**
 * Conditions the menu knows beyond rights and features: "signedIn" and "signInOff" for the
 * sign-in mode, "pollsForMe" for date polls meant for the member, "parentAlso" for a member
 * whose children play too.
 */
export type NavCondition = 'signedIn' | 'signInOff' | 'pollsForMe' | 'parentAlso';

export interface NavPlace {
	group: NavGroupKey;
	label: string;
	icon: IconName;
	/** Shown in the header and the mobile tab bar, not only in "Mehr". */
	primary?: true;
	when?: NavCondition;
	/** Within its group, after the places with a lower one; the registry's order otherwise. */
	order?: number;
}

const ADMIN = ['mitglieder.verwalten'] as const satisfies Right[];
/** What gives or takes away a way in, on the profile and on its areas' pages. */
const PROFILE_CLOSED = ['password', 'link', 'appRevoke', 'feed', 'feedRevoke', 'everywhere'] as const;
const PIECES = ['stuecke.bearbeiten'] as const satisfies Right[];
const PROGRAMMES = ['programme.bearbeiten'] as const satisfies Right[];
/** Setup and status: open while sign-in is off (that's how a new deployment is set up), afterwards for admins. */
const SETUP = { rights: ADMIN, signInOff: 'open' } as const;
const SIGN_IN = { public: true, apps: false } as const;

export const PAGES = {
	// ------------------------------------------------------------ the members' music
	'/': {},
	'/zu-erledigen': {},
	'/meine-noten': { nav: [{ group: 'musik', label: t.nav.myParts, icon: 'parts', primary: true }] },
	'/kalender': { nav: [{ group: 'musik', label: t.nav.concerts, icon: 'calendar', primary: true }] },
	'/kalender/[id]': {},
	// Every date ahead answered on one page (#569).
	'/kalender/antworten': { feature: 'signups' },
	'/kalender/[id]/programm': { rights: PROGRAMMES },
	'/kalender/[id]/probenplan': { rights: PROGRAMMES },
	'/kalender/[id]/drucken': { shownTo: PROGRAMMES },
	'/kalender/[id]/musikfolge.csv': { feature: 'musicReport', rights: PROGRAMMES, endpoint: true },
	'/kalender/[id]/stimmensatz': { rights: PIECES },
	// The Bestuhlungsplan from the sign-ups: names, so for those who see who comes.
	'/kalender/[id]/bestuhlung': { feature: 'signups', rights: ['anmeldungen.sehen'], closedToApps: ['link', 'blockLink'] },
	'/kalender/[id]/anwesenheit': { feature: 'attendance', rights: ['anwesenheit.erfassen'] },
	// Parents help out at a date's Dienste and drive too (#298, #196).
	'/kalender/[id]/dienste': { feature: 'duties', parents: 'open' },
	'/kalender/[id]/karten': { feature: 'tickets', rights: ['karten.verwalten'] },
	'/kalender/[id]/karten/gaeste.csv': { feature: 'tickets', rights: ['karten.verwalten'], endpoint: true },
	// A member's calendar feed (#122): calendar apps have no session; the signed token in the address is the key.
	'/kalender/[token].ics': { feature: 'calendarFeed', public: true, endpoint: true },
	'/stuecke': { nav: [{ group: 'musik', label: t.nav.pieces, icon: 'music' }] },
	// A new piece, with suggestions from Wikidata and IMSLP.
	'/stuecke/neu': { rights: ['archiv.bearbeiten'] },
	// Piles of percussion cut into their parts, as an assistant proposes; the browser draws and cuts.
	'/stuecke/aufteilen': { rights: ['archiv.bearbeiten'] },
	'/stuecke/aufteilen/bogen': { rights: ['archiv.bearbeiten'], endpoint: true, apps: false },
	'/stuecke/[id]': {},
	'/stuecke/[id]/bearbeiten': { rights: PIECES },
	// Its files, scans and who plays what; each section only for whose rights cover it.
	'/stuecke/[id]/noten': { rights: ['stuecke.bearbeiten', 'archiv.bearbeiten', 'programme.bearbeiten'] },
	'/stuecke/[id]/stimmensatz': { rights: PIECES },
	// A missing part cut out of the score, staff by staff; the browser reads the PDF and makes the new one.
	'/stuecke/[id]/aus-partitur': { rights: PIECES },
	'/stuecke/[id]/hochladen': { endpoint: true },
	// Asking for a scan of a part or piece the archive lacks: onto the scanning team's board.
	'/scan-wunsch': {},
	// The Übebereich's drills (#300): on the device, so also with sign-in off. /ueben/<file> is the practice viewer of a part, which stays.
	'/ueben': { feature: 'drills', nav: [{ group: 'musik', label: t.nav.drills, icon: 'note' }] },
	// The member's own practice time; it also counts while the drills are off.
	'/ueben/zeit': {},
	// Everyone's trees together (#665), which stand on that practice time.
	'/ueben/wald': {},
	'/ueben/[id]': {},
	'/ueben/[id]/werkzeuge': {},
	// The random mode: picks a part and opens it in the viewer, so it stays with it when the drills are off.
	'/ueben/zufall': {},
	// A member's own scores (PDFs, or found on IMSLP), kept on their device only.
	'/ueben/eigene': {},
	// A member's own look back at the year (#592); from the profile, and from the start page around New Year.
	'/rueckblick': {},
	'/chronik': { feature: 'chronicle', nav: [{ group: 'musik', label: t.nav.chronicle, icon: 'history' }] },
	'/chronik/saison': { feature: 'chronicle', rights: ADMIN },

	// ------------------------------------------------------------ joining in (with sign-in on)
	'/wuensche': { feature: 'wishes', nav: [{ group: 'mitmachen', label: t.nav.wishes, icon: 'bulb' }] },
	'/termine': { feature: 'polls', nav: [{ group: 'mitmachen', label: t.nav.polls, icon: 'poll', when: 'pollsForMe' }] },
	'/termine/[id]': { feature: 'polls' },
	// A member's own proposal to their section (#622).
	'/termine/stimmprobe': { feature: 'polls' },
	// Konzert- and Probenfahrten (#334): sign up, and the plan of each day; parents for their child (#299).
	'/fahrten': {
		feature: 'trips',
		parents: 'open',
		nav: [
			{ group: 'mitmachen', label: t.nav.trips, icon: 'suitcase' },
			{ group: 'eltern', label: t.nav.trips, icon: 'suitcase', order: 1 }
		]
	},
	'/fahrten/[id]': { feature: 'trips', parents: 'open' },
	'/fahrten/[id]/listen': { feature: 'trips', parents: 'open' },
	'/fahrten/[id]/plan': { feature: 'trips', parents: 'open' },
	'/fahrten/[id]/packliste': { feature: 'trips', parents: 'open' },
	'/fahrten/[id]/auswertung': { feature: 'trips', parents: 'open' },
	'/fahrten/[id]/auswertung/[liste].csv': { feature: 'trips', parents: 'open', endpoint: true },
	'/fahrten/[id]/kosten': { feature: 'trips', parents: 'open', shownTo: ['fahrten.bearbeiten'] },
	'/fahrten/[id]/transport': { feature: 'trips', parents: 'open', shownTo: ['fahrten.bearbeiten'] },
	'/fahrten/[id]/unterkunft': { feature: 'trips', parents: 'open', shownTo: ['fahrten.bearbeiten'] },
	'/fahrten/[id]/bild': { feature: 'trips', parents: 'open', endpoint: true },
	// Photos and impressions of concerts, rehearsals and trips (#66).
	'/fotos': { feature: 'album', nav: [{ group: 'mitmachen', label: t.nav.album, icon: 'camera' }] },
	'/fotos/neu': { feature: 'album' },
	'/fotos/[type]/[id]': { feature: 'album' },
	'/fotos/freigabe': { feature: 'album', rights: ['fotos.freigeben'] },
	// Memories sent through the website, waiting for the same people.
	'/fotos/geschichten': { feature: 'album', rights: ['fotos.freigeben'] },
	// The parents' area (#395): a parent account's start page, and for a member whose children play too.
	'/eltern': {
		feature: 'parents',
		parents: 'only',
		nav: [
			{ group: 'mitmachen', label: t.nav.parents, icon: 'users', when: 'parentAlso' },
			{ group: 'eltern', label: t.nav.parents, icon: 'users', primary: true }
		]
	},
	// The parents' messages go to the Leitung through the Kummerkasten: they need both.
	'/eltern/nachrichten': { feature: ['kummer', 'parents'], parents: 'open', nav: [{ group: 'eltern', label: t.nav.parentMessages, icon: 'mail', primary: true }] },
	// Anonymous messages to the Leitung, and its inbox for those who read it.
	'/kummerkasten': { feature: 'kummer', parents: 'open', nav: [{ group: 'mitmachen', label: t.nav.kummer, icon: 'mail' }] },
	'/kummerkasten/[id]': { feature: 'kummer', parents: 'open' },
	// Behind the avatar in the header; in the tab bar for parents, and for members without the Übebereich (see primaryNav).
	'/profil': {
		parents: 'open',
		closedToApps: PROFILE_CLOSED,
		nav: [
			{ group: 'mitmachen', label: t.nav.profile, icon: 'user', primary: true },
			{ group: 'eltern', label: t.nav.profile, icon: 'user', primary: true, order: 2 }
		]
	},
	// Its areas (#625), with the same forms.
	'/profil/[area]': { parents: 'open', closedToApps: PROFILE_CLOSED },
	'/profil/daten.json': { parents: 'open', endpoint: true },

	// ------------------------------------------------------------ the Pflege: the Notenwart's desk
	'/meldungen': { rights: PIECES, nav: [{ group: 'pflege', label: t.nav.reports, icon: 'flag' }] },
	'/fehlende-stimmen': { shownTo: PIECES, nav: [{ group: 'pflege', label: t.nav.gaps, icon: 'alert' }] },
	'/stuecke/angaben': { rights: PIECES, nav: [{ group: 'pflege', label: t.nav.details, icon: 'sparkle' }] },
	// One spelling per composer, and many missing genres at once (#638); from "Angaben ergänzen".
	'/stuecke/komponisten': { rights: PIECES },
	// The same pieces one card at a time, with what Wikidata and IMSLP propose.
	'/stuecke/angaben/pruefen': { rights: PIECES },
	// Composer and arranger from the notes: the browser draws the title pages, an assistant reads them.
	'/stuecke/angaben/titelseiten': { rights: PIECES },
	'/stuecke/angaben/titelseiten/bild': { rights: PIECES, endpoint: true, apps: false },
	'/namen': { rights: PIECES, nav: [{ group: 'pflege', label: t.nav.naming, icon: 'text' }] },
	'/namen/umbenennen': { rights: PIECES, endpoint: true },
	'/leihmaterial': { feature: 'loans', rights: PIECES, nav: [{ group: 'pflege', label: t.nav.loans, icon: 'loan' }] },
	// The choirs and orchestras concerts are given with, for those who plan the programmes.
	'/ensembles': { rights: PROGRAMMES, nav: [{ group: 'pflege', label: t.nav.ensembles, icon: 'users' }] },

	// ------------------------------------------------------------ the Verwaltung: the organisers' work (the members, then the orchestra and the app)
	'/verwaltung': {},
	// The error page `handle` renders for a refused Seite; parents may be refused too.
	'/verweigert/[status]': { parents: 'open', apps: false },
	'/admin': { rights: ADMIN, closedToApps: ['link', 'everywhere', 'invite', 'inviteGroup', 'inviteRevoke', 'addMember', 'approve'], nav: [{ group: 'mitglieder', label: t.nav.admin, icon: 'shield', when: 'signedIn' }] },
	// Members offer to look after someone new (#667); the page itself lets only the admins pair.
	'/patenschaften': {},
	'/admin/orchesterwechsel': { rights: ADMIN },
	// Who asked to play along on the website (#621); inviting stays in the browser, as on /admin.
	'/admin/mitspielen': { rights: ADMIN, closedToApps: ['invite'] },
	// Notices to the parents, shown in their area.
	'/eltern/mitteilungen': { feature: 'parents', parents: 'open', rights: ['eltern.informieren'], nav: [{ group: 'mitglieder', label: t.nav.parentNotices, icon: 'bell', when: 'signedIn' }] },
	// The instruments the orchestra lends to members (#296).
	'/leihinstrumente': { feature: 'lending', rights: ['instrumente.verwalten'], nav: [{ group: 'verwaltung', label: t.nav.lending, icon: 'loan', when: 'signedIn' }] },
	'/leihinstrumente/[id]': { feature: 'lending', rights: ['instrumente.verwalten'] },
	// Dienste for concerts (#298): open places and who did how many.
	'/dienste': { feature: 'duties', rights: ['dienste.verwalten'], nav: [{ group: 'verwaltung', label: t.nav.duties, icon: 'users', when: 'signedIn' }] },
	// The texts of the orchestra's own website, which sends them itself (/api/website-texte).
	'/website': { rights: ['website.bearbeiten'], nav: [{ group: 'verwaltung', label: t.nav.website, icon: 'globe', when: 'signedIn' }] },
	// Who may appear in photos and videos (#299), for those who see who comes.
	'/fotoerlaubnis': { rights: ['anmeldungen.sehen'], nav: [{ group: 'mitglieder', label: t.nav.photos, icon: 'camera', when: 'signedIn' }] },
	// What members share from the Übebereich with their conductor and teachers (#300). The Seite
	// answers 404 itself to everyone else, as if it weren't there.
	'/ueben/stand': { feature: 'drills', shownTo: ['ueben.begleiten'], nav: [{ group: 'mitglieder', label: t.nav.drillsOverview, icon: 'note', when: 'signedIn' }] },
	// Every setting in one place (#185); while sign-in is off, the status is where setting up starts.
	'/einstellungen': { ...SETUP, nav: [{ group: 'verwaltung', label: t.nav.settings, icon: 'sliders', when: 'signedIn' }] },
	'/einstellungen/status': { ...SETUP, nav: [{ group: 'verwaltung', label: t.nav.settings, icon: 'sliders', when: 'signInOff' }] },
	'/einstellungen/daten': SETUP,
	'/api/daten': { ...SETUP, endpoint: true },

	// ------------------------------------------------------------ concert tickets (docs/tickets-plan.md)
	'/einlass/[concert]': { feature: 'tickets', rights: ['karten.einlass'] },
	'/api/einlass/[concert]': { feature: 'tickets', rights: ['karten.einlass'], endpoint: true },
	// The website's sale, and a buyer's tickets, whose address holds the order's long random id.
	'/api/karten/[concert]': { feature: 'tickets', public: true, endpoint: true },
	'/karte/[order]': { feature: 'tickets', public: true, parents: 'open' },

	// ------------------------------------------------------------ signing in
	'/anmelden': SIGN_IN,
	'/zugang': SIGN_IN,
	'/auth/callback': { ...SIGN_IN, endpoint: true },
	'/auth/einladung/[token]': SIGN_IN,
	'/auth/konto': { ...SIGN_IN, endpoint: true },
	'/auth/link/[token]': SIGN_IN,
	'/auth/login': { ...SIGN_IN, endpoint: true },
	'/auth/logout': { ...SIGN_IN, endpoint: true },
	'/auth/oidc/callback': { ...SIGN_IN, endpoint: true },
	'/auth/oidc/login': { ...SIGN_IN, endpoint: true },
	'/auth/passwort': SIGN_IN,
	'/auth/passwort/[token]': SIGN_IN,
	// Answering a sign-up from a reminder email (#123): the signed link is the proof.
	'/antwort/[token]': SIGN_IN,
	// Answering a date poll from a personal link: the same, one link per person and poll.
	'/antwort/umfrage/[token]': { ...SIGN_IN, feature: 'polls' },
	// What someone helping out at a concert needs (#620): the signed link is the proof.
	'/aushilfe/[token]': { ...SIGN_IN, feature: 'signups' },
	'/aushilfe/[token]/noten/[id]': { ...SIGN_IN, feature: 'signups', endpoint: true },
	// Linked from Google's sign-in screen, so they must be readable without an account.
	'/datenschutz': { public: true },
	'/nutzungsbedingungen': { public: true },
	// How to put the app on the home screen (#279): shared in the orchestra's chat before anyone signs in.
	'/install': { public: true },

	// ------------------------------------------------------------ apps over MCP and the REST API (docs/wiki/MCP.md, API.md)
	// Discovery, registration and the token endpoint are open by the protocol; /mcp and the REST
	// API check their bearer token themselves. The consent page needs the member signed in.
	'/mcp': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/.well-known/oauth-authorization-server/[...rest]': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/.well-known/oauth-protected-resource/[...rest]': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/oauth/authorize': { feature: 'mcp', apps: false },
	'/oauth/register': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/oauth/token': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/oauth/revoke': { feature: 'mcp', public: true, apps: false, endpoint: true },
	'/api/v1': { feature: 'mcp', public: true, endpoint: true },
	'/api/v1/[tool]': { feature: 'mcp', public: true, endpoint: true },

	// ------------------------------------------------------------ the app's own endpoints
	'/api/health': { public: true, endpoint: true },
	// The deploy's smoke test warms the caches without a session; it reports only what loaded.
	'/api/warm': { public: true, parents: 'open', endpoint: true },
	// The browser's reports of what the script policy would block (#358) come without the sign-in.
	'/api/csp': { public: true, endpoint: true },
	// Published concerts and photos for the orchestra's website (#197, #66): only what was made public.
	'/api/konzerte': { public: true, endpoint: true },
	'/api/konzerte.ics': { public: true, endpoint: true },
	'/api/fahrten': { feature: 'trips', public: true, endpoint: true },
	// The instruments the website says the orchestras are looking for, ticked on /website.
	'/api/lieblingsstueck': { public: true, endpoint: true },
	'/api/gesucht': { public: true, endpoint: true },
	// Rehearsals of the grown-ups' orchestras anyone may come and try, opened on their page.
	'/api/offene-proben': { public: true, endpoint: true },
	// The website's texts: read by anyone, sent only by the website itself (checked there).
	'/api/website-texte': { public: true, endpoint: true },
	'/api/fotos': { feature: 'album', public: true, endpoint: true },
	'/api/fotos/[id]/[size]': { feature: 'album', public: true, endpoint: true },
	// Messages from the website's forms: mailed to the orchestra, never stored.
	'/api/nachricht': { public: true, endpoint: true },
	// Memories for the website: the approved ones to read; only the website itself sends new ones (checked there).
	'/api/geschichten': { feature: 'album', public: true, endpoint: true },
	'/api/geschichten/[id]/[size]': { feature: 'album', public: true, endpoint: true },
	// What the club collects money for, entered on /website.
	'/api/spendenprojekt': { public: true, endpoint: true },
	// Emails about concerts: signing up, confirming, leaving; only the website itself may call it (checked there).
	'/api/konzertmails': { public: true, endpoint: true },
	// Browsers fetch the manifest without cookies; pdf.js's and Tesseract's files only redirect to the bundled ones.
	'/manifest.webmanifest': { public: true, endpoint: true },
	'/pdfjs-wasm/[file]': { public: true, endpoint: true },
	'/tesseract/[file]': { public: true, endpoint: true },
	'/api/fehler': { parents: 'open', endpoint: true },
	'/api/push': { parents: 'open', endpoint: true },
	'/api/push/test': { parents: 'open', endpoint: true },
	'/api/seitenaufruf': { parents: 'open', endpoint: true },
	'/api/tempo': { parents: 'open', endpoint: true },
	'/api/filmbild': { endpoint: true },
	'/api/hoerbeispiel/[id]': { endpoint: true },
	'/api/werke': { rights: ['stuecke.bearbeiten', 'archiv.bearbeiten'], endpoint: true },
	'/api/aufnahmen': { rights: ['stuecke.bearbeiten', 'archiv.bearbeiten'], endpoint: true },
	'/api/imslp': { rights: PIECES, endpoint: true },
	'/api/youtube/[id]': { rights: PIECES, endpoint: true },
	'/api/jobs': { endpoint: true },
	'/api/meldungen': { endpoint: true },
	'/api/noten/[id]': { endpoint: true },
	'/api/offline': { endpoint: true },
	'/api/orte': { endpoint: true },
	'/api/portraet': { endpoint: true },
	// Photos of a lent instrument: its borrower or a keeper, decided there.
	'/api/leihinstrumente/[id]/[size]': { feature: 'lending', endpoint: true },
	// Parts members upload for the archive: their sender's and the librarians' alone, decided there.
	'/api/stimmen/hochgeladen': { endpoint: true },
	'/api/stimmen/hochgeladen/[id]': { endpoint: true },
	'/api/suche': { endpoint: true },
	'/api/ueben': { endpoint: true },
	'/api/ueben/imslp': { endpoint: true },
	'/api/ueben/notizen': { endpoint: true },
	'/api/ueben/notizen/angebot': { endpoint: true },
	'/api/ueben/notizen/teilen': { endpoint: true },
	'/api/ueben/balken': { endpoint: true },
	'/api/ueben/einspielungen': { endpoint: true },
	'/api/ueben/einspielungen/[id]': { endpoint: true },
	'/api/ueben/fortschritt': { feature: 'drills', endpoint: true },
	'/api/ueben/runde': { feature: 'drills', endpoint: true },
	'/api/ueben/tage': { feature: 'drills', endpoint: true },
	'/api/ueben/teilen': { feature: 'drills', endpoint: true },
	'/demo': { parents: 'open', endpoint: true },
	'/demo/hochladen/[session]': { parents: 'open', endpoint: true }
} as const satisfies Record<RouteId, Page>;

// ---------------------------------------------------------------- addresses

/** The route of a path, as SvelteKit's router picks it: a fixed segment before a parameter. */
interface Matcher {
	id: RouteId;
	pattern: RegExp;
	/** Per segment: 3 fixed, 2 fixed text around a parameter, 1 a parameter, 0 the rest. */
	rank: number[];
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matcher(id: RouteId): Matcher {
	const segments = id.split('/').filter(Boolean);
	const rank: number[] = [];
	const parts = segments.map((segment) => {
		if (/^\[\.\.\.\w+\]$/.test(segment)) {
			rank.push(0);
			return '(?:/.*)?';
		}
		const pieces = segment.split(/(\[\w+\])/).filter(Boolean);
		const dynamic = pieces.some((piece) => piece.startsWith('['));
		rank.push(!dynamic ? 3 : pieces.length > 1 ? 2 : 1);
		return '/' + pieces.map((piece) => (piece.startsWith('[') ? '[^/]+?' : escape(piece))).join('');
	});
	return { id, pattern: new RegExp(`^${parts.join('')}/?$`), rank };
}

// Pure, so the browser bundle (which needs only the menu) leaves it out.
const MATCHERS = /* @__PURE__ */ (Object.keys(PAGES) as RouteId[]).map(matcher);

function moreSpecific(a: Matcher, b: Matcher): number {
	for (let i = 0; i < Math.max(a.rank.length, b.rank.length); i++) {
		const diff = (b.rank[i] ?? -1) - (a.rank[i] ?? -1);
		if (diff) return diff;
	}
	return 0;
}

/** The route a path belongs to; its page data ("…/__data.json") counts as the Seite. */
export function routeOf(path: string): RouteId | undefined {
	const plain = path.replace(/\/__data\.json$/, '') || '/';
	return MATCHERS.filter((one) => one.pattern.test(plain)).sort(moreSpecific)[0]?.id;
}

export const pageOf = (route: RouteId | null | undefined): Page | undefined => (route ? (PAGES as Record<RouteId, Page>)[route] : undefined);

const featuresOf = (page: Page | undefined): readonly Feature[] => (!page?.feature ? [] : typeof page.feature === 'string' ? [page.feature] : page.feature);

// ---------------------------------------------------------------- who may open it

type Rights = readonly Right[] | ReadonlySet<Right>;

const holds = (rights: Rights, wanted: readonly Right[]) =>
	wanted.some((right) => (Array.isArray(rights) ? (rights as readonly Right[]).includes(right) : (rights as ReadonlySet<Right>).has(right)));

/** The feature of a path that is off, so the path answers 404 (#134). */
export function featureOff(route: RouteId | null | undefined, isOn: (feature: Feature) => boolean): Feature | undefined {
	return featuresOf(pageOf(route)).find((feature) => !isOn(feature));
}

/** Whether the rights open the Seite; with sign-in off, setup Seiten open without them. */
export function rightsOpen(page: Page | undefined, rights: Rights, auth: 'on' | 'off'): boolean {
	if (!page?.rights) return true;
	return (auth === 'off' && page.signInOff === 'open') || holds(rights, page.rights);
}

/**
 * Why a request may not reach its route, as the status to answer with: 404 while its feature is
 * off (so a turned-off part doesn't give itself away), 401 or 403 without a right that opens it.
 */
export function refusalOf(route: RouteId | null | undefined, access: Access, auth: 'on' | 'off', isOn: (feature: Feature) => boolean): 401 | 403 | 404 | null {
	if (featureOff(route, isOn)) return 404;
	if (rightsOpen(pageOf(route), access.rights, auth)) return null;
	return access.user || auth === 'off' ? 403 : 401;
}

/** The feature a path belongs to, the first one that matters; see featureOff to test them all. */
export function featureOfPath(path: string): Feature | undefined {
	return featuresOf(pageOf(routeOf(path)))[0];
}

/** Paths anyone may open, signed in or not. */
export function isPublicPath(path: string): boolean {
	return !!pageOf(routeOf(path))?.public;
}

/** Paths a parent account may open: its own area and what it shares with the members. */
export function parentMayOpen(path: string): boolean {
	return !!pageOf(routeOf(path))?.parents;
}

/** Whether an app may open the path, and send the form action if there is one. */
export function appsMayOpen(path: string, action: string | undefined): boolean {
	const page = pageOf(routeOf(path));
	if (!page) return true;
	if (page.apps === false) return false;
	return !action || !page.closedToApps?.includes(action);
}

/** The Seiten listed for this person: the feature on, and one of the rights that list it. */
export function listedFor(page: Page, rights: Rights, auth: 'on' | 'off', isOn: (feature: Feature) => boolean): boolean {
	if (featuresOf(page).some((feature) => !isOn(feature))) return false;
	const wanted = page.shownTo ?? page.rights;
	return !wanted || (auth === 'off' && page.signInOff === 'open') || holds(rights, wanted);
}
