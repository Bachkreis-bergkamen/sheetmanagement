import type { Access } from '#lib/access/access.ts';
import { accessForEmail } from '../auth/index.ts';
import { json } from './http.ts';
import { bearer, oauthSetup, readAccess, type Scope } from './oauth.ts';

/**
 * Who an app's bearer token acts for (docs/wiki/MCP.md, docs/wiki/API.md): the member of the
 * grant, with their rights read from "Mitglieder" on every request as for a session. Used by
 * /mcp, the REST API under /api/v1 and every page and action an app reaches with the token.
 */

export interface AppAccess {
	access: Access;
	email: string;
	scopes: Scope[];
	/** The app's name, as the member saw it on the consent page. */
	client: string;
}

/** Where a client learns how to get a token (RFC 9728, 5.1). */
export const resourceMetadataUrl = (origin: string) => `${origin}/.well-known/oauth-protected-resource/mcp`;

/** 401 with where to find the authorization server: how a client starts the sign-in. */
export function unauthorized(origin: string, tokenGiven: boolean): Response {
	const challenge = `Bearer resource_metadata="${resourceMetadataUrl(origin)}"${tokenGiven ? ', error="invalid_token", error_description="The access token is invalid, expired or revoked."' : ''}`;
	return json({ error: 'invalid_token', error_description: 'Sign in through OAuth first.' }, 401, { 'www-authenticate': challenge });
}

/** 403 for a write on a connection that may only read; a client that supports it asks for more. */
export function readOnly(origin: string): Response {
	return json({ error: 'insufficient_scope', error_description: 'This connection may only read. Connect again and leave “write” ticked.' }, 403, {
		'www-authenticate': `Bearer error="insufficient_scope", scope="read write", resource_metadata="${resourceMetadataUrl(origin)}"`
	});
}

/** 403 for something no app may do, whatever the member's rights: it's theirs to do in the browser. */
export function notForApps(what = 'Apps can’t do this; the member does it in the browser.'): Response {
	return json({ error: 'forbidden', error_description: what }, 403);
}

/**
 * The member behind the request's bearer token, or the answer to give instead: 404 while MCP is
 * off, 401 without a valid token, 503 while the member list can't be read, 403 for someone
 * removed from "Mitglieder" or a parent account (which sees only the parents' area).
 */
export async function appAccess(request: Request, origin: string): Promise<{ ok: true; app: AppAccess } | { ok: false; response: Response }> {
	const setup = oauthSetup();
	if (!setup) return { ok: false, response: new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } }) };
	const token = bearer(request);
	const found = await readAccess(token, setup.secret, origin);
	if (!found) return { ok: false, response: unauthorized(origin, !!token) };
	const access = await accessForEmail(found.grant.email, setup.auth);
	if (access.unavailable) {
		return { ok: false, response: json({ error: 'temporarily_unavailable', error_description: 'The member list can’t be read just now; try again in a minute.' }, 503, { 'retry-after': '60' }) };
	}
	if (!access.member || access.parent?.only || !access.rights.has('ansehen')) {
		return {
			ok: false,
			response: json({ error: 'insufficient_scope', error_description: 'This account has no access to the orchestra’s data any more.' }, 403, {
				'www-authenticate': 'Bearer error="insufficient_scope", error_description="No access to the orchestra’s data."'
			})
		};
	}
	return { ok: true, app: { access, email: found.grant.email, scopes: found.scopes, client: found.grant.client } };
}

/**
 * What no app may do with a token, whatever the member may: sign in or out, make or change
 * sign-in credentials (passwords, access links, invitations, calendar feeds, other apps' connections) or give
 * consent. An app acts for the member; it never gets a way in of its own. The page tools also
 * withhold such links where a page shows them (withheld() in mcp/pages.ts).
 */
const CLOSED_PATHS = /^\/(anmelden|zugang|auth|oauth|antwort|mcp|\.well-known)(\/|$)/;
const CLOSED_ACTIONS: Record<string, readonly string[]> = {
	'/profil': ['password', 'link', 'appRevoke', 'feed', 'feedRevoke'],
	// An invitation is a way in for whoever holds its link; the app never sees an id to revoke either.
	// A new member or an approved request is one for whoever holds that address, so an app acting
	// for an admin can't add one (its own provider's address, say). editMember refuses new aliases.
	'/admin': ['link', 'invite', 'inviteRevoke', 'addMember', 'approve']
};

/** Whether an app may open this address with its token. A form action is the query key starting with "/", as SvelteKit reads it. */
export function openToApps(given: string, search: string): boolean {
	// As the router reads it: "/%70rofil" is /profil.
	let path: string;
	try {
		path = decodeURI(given);
	} catch {
		return false;
	}
	if (CLOSED_PATHS.test(path)) return false;
	const closed = CLOSED_ACTIONS[path.replace(/\/+$/, '') || '/'];
	if (!closed) return true;
	const actions = [...new URLSearchParams(search).keys()].filter((key) => key.startsWith('/')).map((key) => key.slice(1));
	return !actions.some((action) => closed.includes(action));
}

/**
 * The page tools' own requests (mcp/pages.ts): an app's token opens the app's pages only through
 * them, so what they withhold stays withheld. They go through SvelteKit's fetch inside the Worker
 * with this header; its key is random per Worker instance and never leaves it.
 */
export const PAGE_TOOL_HEADER = 'x-noten-page-tool';
let key: string | undefined;
// Made on first use: a Worker may not make random values at startup.
export const pageToolKey = () => (key ??= `${crypto.randomUUID()}${crypto.randomUUID()}`);

export function fromPageTool(request: Request): boolean {
	const given = request.headers.get(PAGE_TOOL_HEADER) ?? '';
	const expected = pageToolKey();
	if (given.length !== expected.length) return false;
	let differs = 0;
	for (let i = 0; i < expected.length; i++) differs |= given.charCodeAt(i) ^ expected.charCodeAt(i);
	return differs === 0;
}

/**
 * The member an outer request (/mcp, /api/v1) already found for its token, while its tools run.
 * The page tools' own requests carry the same token and take it from here instead of checking the
 * token and reading "Mitglieder" again for every page. Kept only while a call is running.
 */
const resolved = new Map<string, { app: AppAccess; users: number }>();

export async function sharingAppAccess<T>(request: Request, app: AppAccess, run: () => Promise<T>): Promise<T> {
	const token = bearer(request);
	if (!token) return run();
	const entry = resolved.get(token) ?? { app, users: 0 };
	// The newest read of the member's rights counts for every call with this token.
	entry.app = app;
	entry.users++;
	resolved.set(token, entry);
	try {
		return await run();
	} finally {
		if (--entry.users === 0) resolved.delete(token);
	}
}

/** For a page tool's own request only: the access its outer request found for the same token. */
export function sharedAppAccess(request: Request): AppAccess | undefined {
	const token = bearer(request);
	return token && fromPageTool(request) ? resolved.get(token)?.app : undefined;
}

/** The addresses an app calls with its token itself; everything else it reaches through the page tools. */
export const API_PATHS = /^\/api\/v1(\/|$)/;
