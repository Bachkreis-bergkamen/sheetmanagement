import { error, type Cookies } from '@sveltejs/kit';
import { parseEmailList, resolveAccess, type Access, type Right, type User } from '#lib/access/access.ts';
import { DEMO_ADMIN, DEMO_MEMBER, DEMO_PARENT } from '../demo/data.ts';
import { getStore } from '../db/index.ts';
import { appEnv, isDemo } from '../env.ts';
import { readAccessList } from '../repertoire.ts';
import { linkValid } from './links.ts';
import type { OidcConfig } from './oidc.ts';
import { savedAccounts, withAccount, writeSaved } from './saved.ts';
import { MIN_SECRET_LENGTH, SESSION_DAYS, signSession, verifySession, type Session } from './session.ts';
import * as t from '#lib/i18n/texts.ts';
import { switchedOn } from '#lib/text.ts';

export const SESSION_COOKIE = 'session';
export const STATE_COOKIE = 'oauth_state';

export type AuthConfig =
	| {
			mode: 'off';
			/** "disabled": a client id is set, but FORCE_AUTH=false turned sign-in off. */
			reason: 'not-configured' | 'disabled';
	  }
	| {
			mode: 'on';
			/** Google sign-in is set up (GOOGLE_OAUTH_CLIENT_ID); without it only passwords and access links. */
			google: boolean;
			clientId: string;
			clientSecret: string;
			/** The school's or another OpenID Connect sign-in (#190), from OIDC_ISSUER; null without one. */
			oidc: OidcConfig | null;
			sessionSecret: string;
			bootstrapAdmins: string[];
			/** Settings that are missing or too weak; sign-in fails until they're fixed. */
			problems: string[];
	  };

/** FORCE_AUTH=true (or 1, yes, on): sign-in on without Google, with passwords and access links only. */
export function signInRequired(value: string | undefined): boolean {
	return switchedOn(value);
}

/** FORCE_AUTH=false (or 0, no, off) turns sign-in off; anything else, or nothing, leaves it on. */
export function signInForced(value: string | undefined): boolean {
	return !['false', '0', 'no', 'off'].includes((value ?? '').trim().toLowerCase());
}

/**
 * Sign-in is on as soon as GOOGLE_OAUTH_CLIENT_ID is set, or FORCE_AUTH=true for sign-in with
 * passwords and access links only. Otherwise the app stays open and read-only, as before
 * phase 5, so a deployment can be set up step by step. FORCE_AUTH=false turns it off again
 * without removing the client id, e.g. for an instance that should be open to everyone.
 */
export function authConfig(): AuthConfig {
	const env = appEnv();
	// The demo is "signed in" without Google: as the admin, or as a member to see their view.
	if (isDemo()) {
		return { mode: 'on', google: true, clientId: 'demo', clientSecret: 'demo', oidc: null, sessionSecret: 'demo'.repeat(8), bootstrapAdmins: [DEMO_ADMIN.email], problems: [] };
	}
	const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? '';
	const oidc = oidcConfig(env);
	if (!clientId && !oidc && !signInRequired(env.FORCE_AUTH)) return { mode: 'off', reason: 'not-configured' };
	if (!signInForced(env.FORCE_AUTH)) return { mode: 'off', reason: 'disabled' };
	const google = !!clientId;
	const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? '';
	const givenSecret = env.SESSION_SECRET?.trim() ?? '';
	// Too short counts as none (#449): no session, link or feed is checked with it until it's fixed.
	const sessionSecret = givenSecret.length >= MIN_SECRET_LENGTH ? givenSecret : '';
	const bootstrapAdmins = parseEmailList(env.BOOTSTRAP_ADMINS);
	const problems = [
		...(clientSecret || !google ? [] : [t.messages.notSet('GOOGLE_OAUTH_CLIENT_SECRET')]),
		...oidcProblems(oidc),
		...(sessionSecret ? [] : [t.messages.shortSecret(MIN_SECRET_LENGTH)]),
		...(bootstrapAdmins.length ? [] : [t.messages.noAdmins])
	];
	return { mode: 'on', google, clientId, clientSecret, oidc, sessionSecret, bootstrapAdmins, problems };
}

/** The OpenID Connect sign-in (#190): on as soon as OIDC_ISSUER is set. */
function oidcConfig(env: ReturnType<typeof appEnv>): OidcConfig | null {
	const issuer = env.OIDC_ISSUER?.trim() ?? '';
	if (!issuer) return null;
	return {
		issuer,
		clientId: env.OIDC_CLIENT_ID?.trim() ?? '',
		clientSecret: env.OIDC_CLIENT_SECRET?.trim() ?? '',
		label: env.OIDC_LABEL?.trim() || t.auth.oidc.defaultLabel,
		trustEmail: switchedOn(env.OIDC_TRUST_EMAIL)
	};
}

/** What's missing for the OpenID Connect sign-in: setting names only, no values. */
export function oidcProblems(oidc: OidcConfig | null): string[] {
	if (!oidc) return [];
	let https = false;
	try {
		https = new URL(oidc.issuer).protocol === 'https:';
	} catch {
		// Not a URL at all: the same problem.
	}
	return [
		...(https ? [] : [t.auth.oidc.issuerNotHttps]),
		...(oidc.clientId ? [] : [t.messages.notSet('OIDC_CLIENT_ID')]),
		...(oidc.clientSecret ? [] : [t.messages.notSet('OIDC_CLIENT_SECRET')])
	];
}

/** Signs someone in: a session cookie for SESSION_DAYS, whichever way they proved who they are. */
export async function startSession(cookies: Cookies, secret: string, session: Omit<Session, 'exp'>) {
	const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86_400;
	const token = await signSession({ ...session, exp }, secret);
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: SESSION_DAYS * 86_400
	});
	// On a device with several accounts kept (after "add account"), this one is kept too.
	const saved = await savedAccounts(cookies, secret);
	if (saved.length) writeSaved(cookies, withAccount(saved, { email: session.email, name: session.name, token }));
}

/** The signed-in person's session as signed, e.g. to renew it after a new password or link. */
export async function currentSession(cookies: Cookies): Promise<Session | null> {
	const auth = authConfig();
	return auth.mode === 'on' && auth.sessionSecret ? verifySession(cookies.get(SESSION_COOKIE), auth.sessionSecret) : null;
}

/** Without sign-in everyone may view, and nobody may change anything. */
const OPEN: Access = { user: null, member: true, bootstrapAdmin: false, rights: new Set<Right>(['ansehen']) };

/** Which demo user is "signed in": the admin by default, or the member (cookie set from the demo banner). */
export const DEMO_ROLE_COOKIE = 'demo_rolle';
export const demoUser = (cookies: Cookies) => {
	const role = cookies.get(DEMO_ROLE_COOKIE);
	return role === 'mitglied' ? DEMO_MEMBER : role === 'eltern' ? DEMO_PARENT : DEMO_ADMIN;
};

export async function accessFromCookies(cookies: Cookies, auth: AuthConfig): Promise<Access> {
	if (auth.mode === 'off') return OPEN;
	if (isDemo()) {
		const user = demoUser(cookies);
		return resolveAccess(user, (await readAccessList()).list, auth.bootstrapAdmins);
	}
	const session = auth.sessionSecret ? await verifySession(cookies.get(SESSION_COOKIE), auth.sessionSecret) : null;
	const user: User | null = session ? { email: session.email, name: session.name } : null;
	if (!user) return resolveAccess(null, null, []);
	// A session from a password lasts until the password changes: checked against the account's stamp.
	if (session?.pw !== undefined) {
		const account = await getStore()
			.accountOf(user.email.toLowerCase())
			.catch(() => undefined);
		if (account === undefined) return { ...resolveAccess(user, null, []), unavailable: true };
		if (!account || account.stamp !== session.pw) return resolveAccess(null, null, []);
	}
	// A session from an access link lasts only as long as the link: always checked in the sheet.
	if (session?.link !== undefined) {
		const { list, failed } = await readAccessList();
		if (failed) return { ...resolveAccess(user, null, []), unavailable: true };
		const member = list?.membersByEmail.get(user.email.toLowerCase());
		if (!member || !linkValid(member.linkVersion, session.link)) return resolveAccess(null, null, []);
		return { ...resolveAccess(user, list, auth.bootstrapAdmins), viaLink: true };
	}
	// Bootstrap admins don't depend on the sheet, so a broken sheet can't lock them out.
	if (auth.bootstrapAdmins.includes(user.email.toLowerCase())) return resolveAccess(user, null, auth.bootstrapAdmins);
	const { list, failed } = await readAccessList();
	// Not "no access": an unreadable list says nothing about who's a member.
	if (failed) return { ...resolveAccess(user, null, []), unavailable: true };
	return resolveAccess(user, list, auth.bootstrapAdmins);
}

/**
 * Access for someone known only by their email, as a Google sign-in would get it: an app a
 * member connected over OAuth (docs/wiki/MCP.md). Looked up on every request like a session,
 * so removing the member ends what the app may do at once.
 */
export async function accessForEmail(email: string, auth: Extract<AuthConfig, { mode: 'on' }>): Promise<Access> {
	const address = email.trim().toLowerCase();
	const { list, failed } = await readAccessList();
	const user: User = { email: address, name: list?.membersByEmail.get(address)?.name || address };
	// Bootstrap admins don't depend on the sheet, as in accessFromCookies.
	if (auth.bootstrapAdmins.includes(address)) return resolveAccess(user, null, auth.bootstrapAdmins);
	if (failed) return { ...resolveAccess(user, null, []), unavailable: true };
	return resolveAccess(user, list, auth.bootstrapAdmins);
}

/** Pages anyone may open, signed in or not. */
export function isPublicPath(path: string): boolean {
	return (
		path === '/anmelden' ||
		path === '/zugang' ||
		// Linked from Google's sign-in screen, so they must be readable without an account.
		path === '/datenschutz' ||
		path === '/nutzungsbedingungen' ||
		// How to put the app on the home screen (#279): shared in the orchestra's chat before anyone signs in.
		path === '/install' ||
		path.startsWith('/auth/') ||
		// Answering a sign-up from a reminder email (#123): the signed link is the proof.
		path.startsWith('/antwort/') ||
		path === '/api/health' ||
		// The deploy's smoke test warms the caches without a session; it reports only what loaded.
		path === '/api/warm' ||
		// Browsers fetch the manifest without cookies.
		path === '/manifest.webmanifest' ||
		// pdf.js's WebAssembly files: only redirects to the bundled ones.
		path.startsWith('/pdfjs-wasm/') ||
		// A member's calendar feed (#122): calendar apps have no session; the signed token in the address is the key.
		/^\/kalender\/[^/]+\.ics$/.test(path) ||
		// The browser's reports of what the script policy would block (#358) come without the sign-in.
		path === '/api/csp' ||
		// Published concerts for the orchestra's website (#197): only what an organiser published.
		path === '/api/konzerte' ||
		path === '/api/konzerte.ics' ||
		// Photos for the website (#66): the list holds only what was made public; each image checks itself.
		path === '/api/fotos' ||
		path.startsWith('/api/fotos/') ||
		// Concert tickets (docs/tickets-plan.md): the website's sale, and a buyer's tickets, whose
		// address holds the order's long random id.
		path.startsWith('/api/karten/') ||
		path.startsWith('/karte/') ||
		// Apps connected over MCP (docs/wiki/MCP.md) have no session: discovery, registration and
		// the token endpoint are open by the protocol, and /mcp checks its bearer token itself.
		// The consent page, /oauth/authorize, is not in here: it needs the member signed in.
		path === '/mcp' ||
		path.startsWith('/.well-known/oauth-') ||
		path === '/oauth/register' ||
		path === '/oauth/token' ||
		path === '/oauth/revoke' ||
		// The REST API for apps (docs/wiki/API.md) answers only a bearer token, with its own 401.
		path === '/api/v1' ||
		path.startsWith('/api/v1/')
	);
}

/** For actions and pages that change things: a 403 unless the right is held. */
export function requireRight(locals: App.Locals, right: Right) {
	if (!locals.access.rights.has(right)) {
		error(locals.access.user || locals.auth === 'off' ? 403 : 401, t.messages.noRight);
	}
}

/**
 * Setup and status pages: open while sign-in is off (that's how a new deployment is
 * set up), afterwards for admins only.
 */
export function requireAdminWhenSignInIsOn(locals: App.Locals) {
	if (locals.auth === 'on') requireRight(locals, 'mitglieder.verwalten');
}
