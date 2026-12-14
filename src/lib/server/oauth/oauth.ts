import { normalizeEmail } from '#lib/access/access.ts';
import { authConfig, type AuthConfig } from '../auth/index.ts';
import { base64url, randomToken, signToken, verifyToken } from '../auth/session.ts';
import { getStore, type OAuthGrant } from '../db/index.ts';
import { isOn } from '../env.ts';

/**
 * The OAuth 2.1 authorization server for the MCP server (docs/wiki/MCP.md): apps like Claude
 * connect on a member's consent and act as that member, never as more.
 *
 * - Clients register themselves (RFC 7591) without anything stored: the client id is the
 *   client's name and redirect addresses, signed. Every client is public, so PKCE (S256) is
 *   required on every authorization.
 * - The code is signed too, lives two minutes and is taken once (claimRequest).
 * - A consent is a row in `oauth_grants`, which the member sees and revokes on /profil. Access
 *   tokens are signed, last an hour and name their grant, so a revoked grant ends them at once.
 *   The refresh token is random, kept as its hash and replaced on every use; a used one shown
 *   again ends the grant (OAuth 2.1, 4.3.1), since only a copy can be shown twice.
 *
 * Every value is signed with SESSION_SECRET under its own purpose, so none passes for another
 * or for a session.
 */

export const SCOPES = ['read', 'write'] as const;
export type Scope = (typeof SCOPES)[number];

export const ACCESS_SECONDS = 60 * 60;
export const CODE_SECONDS = 2 * 60;
/** A connection not used for this long ends; the daily retention job forgets it. */
export const GRANT_IDLE_DAYS = 90;

const CLIENT = 'oauth-client';
const CODE = 'oauth-code';
const ACCESS = 'oauth-access';

const MAX_REDIRECTS = 5;
const MAX_URI = 500;
const MAX_NAME = 80;

/** The MCP endpoint: the resource every access token is for (RFC 8707). */
export const mcpResource = (origin: string) => `${origin}/mcp`;

/** Sign-in on, a secret to sign with and the feature turned on; otherwise every OAuth address is a 404. */
export function oauthSetup(): { auth: Extract<AuthConfig, { mode: 'on' }>; secret: string } | null {
	const auth = authConfig();
	if (auth.mode !== 'on' || !auth.sessionSecret || !isOn('mcp')) return null;
	return { auth, secret: auth.sessionSecret };
}

export function parseScope(text: string | null | undefined): Scope[] {
	const words = new Set((text ?? '').split(/\s+/));
	return SCOPES.filter((scope) => words.has(scope));
}

export const scopeText = (scopes: readonly Scope[]) => SCOPES.filter((scope) => scopes.includes(scope)).join(' ');

export async function sha256(text: string): Promise<string> {
	return base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

// ---------------------------------------------------------------- clients

export interface Client {
	name: string;
	redirectUris: string[];
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const isLoopback = (url: URL) => url.protocol === 'http:' && LOOPBACK.has(url.hostname);
/** A desktop app's own scheme, reverse-domain like "com.example.app:" (RFC 8252, 7.1). */
const isPrivateScheme = (url: URL) => /^[a-z][a-z0-9+-]*(\.[a-z0-9+-]+)+:$/.test(url.protocol);

/** Where an app may be sent back to: https, a loopback address of a desktop app, or its own scheme. */
export function validRedirect(uri: string): boolean {
	if (uri.length > MAX_URI) return false;
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return false;
	}
	if (url.hash || url.username || url.password) return false;
	return url.protocol === 'https:' || isLoopback(url) || isPrivateScheme(url);
}

/** What the member is shown as the app's address: the host, or the scheme of a desktop app. */
export function redirectHost(uri: string): string {
	const url = new URL(uri);
	return url.host || url.protocol.replace(/:$/, '');
}

/**
 * The registered address, or for a loopback address any port (RFC 8252, 7.3): a desktop app
 * takes whatever port is free each time.
 */
export function redirectAllowed(client: Client, uri: string): boolean {
	if (client.redirectUris.includes(uri)) return true;
	let wanted: URL;
	try {
		wanted = new URL(uri);
	} catch {
		return false;
	}
	if (!isLoopback(wanted)) return false;
	return client.redirectUris.some((registered) => {
		const url = new URL(registered);
		return isLoopback(url) && url.hostname === wanted.hostname && url.pathname === wanted.pathname && url.search === wanted.search;
	});
}

/** The name as the app gave it, without control characters, or its address when it gave none. */
function clientName(name: unknown, redirect: string): string {
	const text = typeof name === 'string' ? name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : '';
	return text.slice(0, MAX_NAME) || redirectHost(redirect);
}

export type Registration = { ok: true; body: Record<string, unknown> } | { ok: false; error: 'invalid_redirect_uri' | 'invalid_client_metadata'; description: string };

/** Dynamic client registration (RFC 7591): nothing is stored, the client id carries it all. */
export async function registerClient(metadata: unknown, secret: string, now = Date.now()): Promise<Registration> {
	if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
		return { ok: false, error: 'invalid_client_metadata', description: 'The body must be a JSON object.' };
	}
	const { redirect_uris: uris, client_name: name, grant_types: grants } = metadata as Record<string, unknown>;
	if (!Array.isArray(uris) || !uris.length || uris.length > MAX_REDIRECTS || !uris.every((uri) => typeof uri === 'string' && validRedirect(uri))) {
		return { ok: false, error: 'invalid_redirect_uri', description: `Give 1 to ${MAX_REDIRECTS} redirect_uris, each https, http on a loopback address, or a reverse-domain scheme.` };
	}
	if (grants !== undefined && (!Array.isArray(grants) || !grants.includes('authorization_code'))) {
		return { ok: false, error: 'invalid_client_metadata', description: 'Only the authorization_code grant (with refresh_token) is supported.' };
	}
	const client: Client = { name: clientName(name, uris[0]), redirectUris: uris };
	return {
		ok: true,
		body: {
			client_id: await signToken(CLIENT, { n: client.name, r: client.redirectUris }, secret),
			client_id_issued_at: Math.floor(now / 1000),
			client_name: client.name,
			redirect_uris: client.redirectUris,
			grant_types: ['authorization_code', 'refresh_token'],
			response_types: ['code'],
			token_endpoint_auth_method: 'none'
		}
	};
}

export async function readClient(clientId: string | null | undefined, secret: string): Promise<Client | null> {
	const data = await verifyToken<{ n: unknown; r: unknown }>(CLIENT, clientId ?? undefined, secret);
	if (!data || typeof data.n !== 'string' || !Array.isArray(data.r) || !data.r.every((uri) => typeof uri === 'string')) return null;
	return { name: data.n, redirectUris: data.r };
}

// ---------------------------------------------------------------- authorization

export interface AuthorizationRequest {
	clientId: string;
	client: Client;
	redirectUri: string;
	state: string | null;
	challenge: string;
	/** What the app asked for; the member may take "write" away. */
	scopes: Scope[];
}

export type AuthorizationCheck =
	| { ok: true; request: AuthorizationRequest }
	/** No app to send the member back to: the page says what's wrong. */
	| { ok: false; shown: 'client' | 'redirect' }
	/** The app is known: it hears what's wrong (RFC 6749, 4.1.2.1). */
	| { ok: false; redirect: string };

const PKCE = /^[A-Za-z0-9\-._~]{43,128}$/;

/** `${redirect}?code=…&state=…&iss=…`, keeping the address's own query. */
export function redirectWith(redirectUri: string, values: Record<string, string | null>): string {
	const url = new URL(redirectUri);
	for (const [key, value] of Object.entries(values)) if (value !== null) url.searchParams.set(key, value);
	return url.toString();
}

/** Accepted as the MCP endpoint: with or without the trailing slash, or the app's origin. */
const resourceMatches = (given: string, origin: string) => [mcpResource(origin), `${mcpResource(origin)}/`, origin, `${origin}/`].includes(given);

export async function readAuthorization(params: URLSearchParams, secret: string, origin: string): Promise<AuthorizationCheck> {
	const clientId = params.get('client_id') ?? '';
	const client = await readClient(clientId, secret);
	if (!client) return { ok: false, shown: 'client' };
	const redirectUri = params.get('redirect_uri') ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : '');
	if (!redirectAllowed(client, redirectUri)) return { ok: false, shown: 'redirect' };
	const state = params.get('state');
	const fail = (error: string, description: string) => ({ ok: false as const, redirect: redirectWith(redirectUri, { error, error_description: description, state, iss: origin }) });
	if (params.get('response_type') !== 'code') return fail('unsupported_response_type', 'Only response_type=code is supported.');
	const challenge = params.get('code_challenge') ?? '';
	if (!PKCE.test(challenge) || params.get('code_challenge_method') !== 'S256') return fail('invalid_request', 'PKCE with code_challenge_method=S256 is required.');
	const resource = params.get('resource');
	if (resource !== null && !resourceMatches(resource, origin)) return fail('invalid_target', `The only resource here is ${mcpResource(origin)}.`);
	// No scope asked for: both, and the member decides about writing.
	const scopes = params.has('scope') ? parseScope(params.get('scope')) : [...SCOPES];
	if (!scopes.includes('read')) return fail('invalid_scope', 'The scope must include "read"; "write" is optional.');
	return { ok: true, request: { clientId, client, redirectUri, state, challenge, scopes } };
}

interface CodeData {
	/** Client id. */
	c: string;
	/** Redirect address. */
	r: string;
	/** PKCE challenge. */
	p: string;
	e: string;
	s: string;
	/** Expiry, seconds since the epoch. */
	x: number;
	/** Its id, to take it only once. */
	j: string;
}

export async function issueCode(request: AuthorizationRequest, email: string, scopes: Scope[], secret: string, now = Date.now()): Promise<string> {
	const data: CodeData = {
		c: request.clientId,
		r: request.redirectUri,
		p: request.challenge,
		e: normalizeEmail(email),
		s: scopeText(scopes),
		x: Math.floor(now / 1000) + CODE_SECONDS,
		j: randomToken(12)
	};
	return signToken(CODE, data, secret);
}

// ---------------------------------------------------------------- tokens

export type TokenResult = { ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 401; error: string; description: string };

const invalidGrant = (description: string): TokenResult => ({ ok: false, status: 400, error: 'invalid_grant', description });

interface AccessData {
	/** Grant id. */
	g: string;
	e: string;
	/** Audience: the MCP endpoint. */
	a: string;
	x: number;
}

async function tokens(grant: Pick<OAuthGrant, 'id' | 'email' | 'scope'>, refreshToken: string, resource: string, secret: string, now: number): Promise<TokenResult> {
	const data: AccessData = { g: grant.id, e: grant.email, a: resource, x: Math.floor(now / 1000) + ACCESS_SECONDS };
	return {
		ok: true,
		body: {
			access_token: await signToken(ACCESS, data, secret),
			token_type: 'Bearer',
			expires_in: ACCESS_SECONDS,
			refresh_token: refreshToken,
			scope: grant.scope
		}
	};
}

const newRefreshToken = (grantId: string) => `${grantId}.${randomToken(32)}`;

/** The token endpoint (application/x-www-form-urlencoded): a code or a refresh token for tokens. */
export async function exchange(form: URLSearchParams, secret: string, origin: string, now = Date.now()): Promise<TokenResult> {
	const kind = form.get('grant_type');
	if (kind === 'authorization_code') return exchangeCode(form, secret, origin, now);
	if (kind === 'refresh_token') return refresh(form, secret, origin, now);
	return { ok: false, status: 400, error: 'unsupported_grant_type', description: 'Use authorization_code or refresh_token.' };
}

async function exchangeCode(form: URLSearchParams, secret: string, origin: string, now: number): Promise<TokenResult> {
	const code = await verifyToken<CodeData>(CODE, form.get('code') ?? undefined, secret);
	if (!code || typeof code.x !== 'number' || code.x * 1000 <= now) return invalidGrant('The code is unknown or expired.');
	if (form.get('client_id') !== code.c) return invalidGrant('The code was issued to another client.');
	if (form.has('redirect_uri') && form.get('redirect_uri') !== code.r) return invalidGrant('redirect_uri differs from the authorization request.');
	const verifier = form.get('code_verifier') ?? '';
	if (!PKCE.test(verifier) || (await sha256(verifier)) !== code.p) return invalidGrant('The code_verifier does not match.');
	const resource = form.get('resource');
	if (resource !== null && !resourceMatches(resource, origin)) return { ok: false, status: 400, error: 'invalid_target', description: `The only resource here is ${mcpResource(origin)}.` };
	const client = await readClient(code.c, secret);
	if (!client) return invalidGrant('The client is unknown.');
	// Once only: a code shown again was copied, or the app retried; either way no second grant.
	const store = getStore();
	const key = `oauth-code:${code.j}`;
	if ((await store.claimRequest(key)) !== 'claimed') return invalidGrant('The code was used already.');
	await store.finishRequest(key, { status: 200, body: '' });

	const id = randomToken(12);
	const refreshToken = newRefreshToken(id);
	const grant = { id, email: code.e, client: client.name, redirectHost: redirectHost(code.r), scope: code.s, refreshHash: await sha256(refreshToken) };
	await store.saveGrant(grant);
	return tokens(grant, refreshToken, mcpResource(origin), secret, now);
}

const idle = (grant: OAuthGrant, now: number) => Date.parse(`${grant.usedAt.replace(' ', 'T')}Z`) < now - GRANT_IDLE_DAYS * 86_400_000;

async function refresh(form: URLSearchParams, secret: string, origin: string, now: number): Promise<TokenResult> {
	const token = form.get('refresh_token') ?? '';
	const id = token.split('.')[0];
	const store = getStore();
	const grant = id ? await store.grantById(id) : null;
	if (!grant) return invalidGrant('The refresh token is unknown or was revoked.');
	if (idle(grant, now)) {
		await store.deleteGrant(grant.id, grant.email);
		return invalidGrant(`The connection went unused for ${GRANT_IDLE_DAYS} days; connect again.`);
	}
	const next = newRefreshToken(grant.id);
	if (!(await store.rotateGrant(grant.id, await sha256(token), await sha256(next)))) {
		// A refresh token that was replaced already: whoever shows it has a copy. End the grant.
		await store.deleteGrant(grant.id, grant.email);
		return invalidGrant('The refresh token was used already; the connection is ended for safety. Connect again.');
	}
	return tokens(grant, next, mcpResource(origin), secret, now);
}

/** Token revocation (RFC 7009): either token ends its grant. Unknown tokens are no error. */
export async function revoke(form: URLSearchParams, secret: string, origin: string, now = Date.now()): Promise<void> {
	const token = form.get('token') ?? '';
	const store = getStore();
	const access = await readAccess(token, secret, origin, now);
	if (access) return store.deleteGrant(access.grant.id, access.grant.email);
	const grant = await store.grantById(token.split('.')[0]);
	if (grant && grant.refreshHash === (await sha256(token))) await store.deleteGrant(grant.id, grant.email);
}

/** The grant behind an access token, if it is ours, for this endpoint, unexpired and not revoked. */
export async function readAccess(token: string | null, secret: string, origin: string, now = Date.now()): Promise<{ grant: OAuthGrant; scopes: Scope[] } | null> {
	if (!token) return null;
	const data = await verifyToken<AccessData>(ACCESS, token, secret);
	if (!data || typeof data.x !== 'number' || data.x * 1000 <= now || data.a !== mcpResource(origin)) return null;
	const grant = await getStore().grantById(data.g);
	if (!grant || grant.email !== data.e) return null;
	return { grant, scopes: parseScope(grant.scope) };
}

/** "Bearer <token>" from the Authorization header. */
export function bearer(request: Request): string | null {
	const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '');
	return match ? match[1] : null;
}

// ---------------------------------------------------------------- discovery

const DOCS = 'https://github.com/Bachkreis-bergkamen/sheetmanagement/wiki/MCP';

/** RFC 8414: where clients find the endpoints. */
export const authorizationServerMetadata = (origin: string) => ({
	issuer: origin,
	authorization_endpoint: `${origin}/oauth/authorize`,
	token_endpoint: `${origin}/oauth/token`,
	registration_endpoint: `${origin}/oauth/register`,
	revocation_endpoint: `${origin}/oauth/revoke`,
	response_types_supported: ['code'],
	response_modes_supported: ['query'],
	grant_types_supported: ['authorization_code', 'refresh_token'],
	code_challenge_methods_supported: ['S256'],
	token_endpoint_auth_methods_supported: ['none'],
	revocation_endpoint_auth_methods_supported: ['none'],
	scopes_supported: [...SCOPES],
	authorization_response_iss_parameter_supported: true,
	service_documentation: DOCS
});

/** RFC 9728: which authorization server guards the MCP endpoint. */
export const protectedResourceMetadata = (origin: string, name: string) => ({
	resource: mcpResource(origin),
	authorization_servers: [origin],
	scopes_supported: [...SCOPES],
	bearer_methods_supported: ['header'],
	resource_name: name,
	resource_documentation: DOCS
});
