import { describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../db/memory.ts';
import type { AuthorizationRequest } from './oauth.ts';

const store = memoryStore();
vi.mock('../db/index.ts', () => ({ getStore: () => store }));

const { exchange, issueCode, readAccess, readAuthorization, redirectAllowed, registerClient, revoke, sha256, validRedirect } = await import('./oauth.ts');

const SECRET = 'x'.repeat(40);
const ORIGIN = 'https://noten.example';
const VERIFIER = 'v'.repeat(50);
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

async function client(metadata: object = { client_name: 'Claude', redirect_uris: [REDIRECT] }) {
	const result = await registerClient(metadata, SECRET);
	if (!result.ok) throw new Error(result.description);
	return result.body.client_id as string;
}

async function authorization(params: Record<string, string>) {
	return readAuthorization(new URLSearchParams(params), SECRET, ORIGIN);
}

async function asked(clientId: string, extra: Record<string, string> = {}): Promise<AuthorizationRequest> {
	const found = await authorization({
		client_id: clientId,
		redirect_uri: REDIRECT,
		response_type: 'code',
		code_challenge: await sha256(VERIFIER),
		code_challenge_method: 'S256',
		state: 's1',
		resource: `${ORIGIN}/mcp`,
		...extra
	});
	if (!found.ok) throw new Error(JSON.stringify(found));
	return found.request;
}

const form = (values: Record<string, string>) => new URLSearchParams(values);

async function connect(scopes: ('read' | 'write')[] = ['read', 'write']) {
	const clientId = await client();
	const request = await asked(clientId);
	const code = await issueCode(request, 'Anna@Example.org', scopes, SECRET);
	const result = await exchange(form({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: VERIFIER }), SECRET, ORIGIN);
	if (!result.ok) throw new Error(result.description);
	return { clientId, code, body: result.body as { access_token: string; refresh_token: string; scope: string; expires_in: number } };
}

describe('client registration', () => {
	it('signs the name and addresses into the client id, without storing anything', async () => {
		const result = await registerClient({ client_name: 'Claude\u0000 ', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'client_secret_basic' }, SECRET);
		expect(result.ok && result.body).toMatchObject({ client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' });
	});

	it('accepts https, loopback http and reverse-domain schemes only', () => {
		expect(validRedirect('https://claude.ai/cb')).toBe(true);
		expect(validRedirect('http://localhost:33418/callback')).toBe(true);
		expect(validRedirect('http://127.0.0.1/cb')).toBe(true);
		expect(validRedirect('com.example.app:/oauth')).toBe(true);
		expect(validRedirect('http://evil.example/cb')).toBe(false);
		expect(validRedirect('javascript:alert(1)')).toBe(false);
		expect(validRedirect('https://claude.ai/cb#x')).toBe(false);
		expect(validRedirect('not a url')).toBe(false);
	});

	it('refuses bad metadata', async () => {
		expect((await registerClient({ redirect_uris: ['http://evil.example'] }, SECRET)).ok).toBe(false);
		expect((await registerClient({ redirect_uris: [] }, SECRET)).ok).toBe(false);
		expect((await registerClient({ redirect_uris: [REDIRECT], grant_types: ['client_credentials'] }, SECRET)).ok).toBe(false);
		expect((await registerClient('[]', SECRET)).ok).toBe(false);
	});

	it('lets a loopback address change its port, nothing else', () => {
		const desktop = { name: 'Claude Code', redirectUris: ['http://localhost:33418/callback'] };
		expect(redirectAllowed(desktop, 'http://localhost:51000/callback')).toBe(true);
		expect(redirectAllowed(desktop, 'http://localhost:51000/other')).toBe(false);
		expect(redirectAllowed(desktop, 'http://127.0.0.1:51000/callback')).toBe(false);
		expect(redirectAllowed({ name: 'Web', redirectUris: [REDIRECT] }, 'https://claude.ai/api/other')).toBe(false);
	});
});

describe('the authorization request', () => {
	it('shows a page for an unknown client or address, and sends other problems back to the app', async () => {
		expect(await authorization({ client_id: 'forged' })).toEqual({ ok: false, shown: 'client' });
		const clientId = await client();
		expect(await authorization({ client_id: clientId, redirect_uri: 'https://evil.example/cb' })).toEqual({ ok: false, shown: 'redirect' });
		const noPkce = await authorization({ client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', state: 's1' });
		expect(!noPkce.ok && 'redirect' in noPkce && new URL(noPkce.redirect).searchParams.get('error')).toBe('invalid_request');
		const plain = await authorization({ client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', code_challenge: VERIFIER, code_challenge_method: 'plain' });
		expect(!plain.ok && 'redirect' in plain && plain.redirect).toContain('error=invalid_request');
		const elsewhere = await authorization({ client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', code_challenge: VERIFIER, code_challenge_method: 'S256', resource: 'https://other.example/mcp' });
		expect(!elsewhere.ok && 'redirect' in elsewhere && elsewhere.redirect).toContain('error=invalid_target');
	});

	it('asks for both scopes when the app names none, and needs read', async () => {
		const clientId = await client();
		expect((await asked(clientId)).scopes).toEqual(['read', 'write']);
		expect((await asked(clientId, { scope: 'read' })).scopes).toEqual(['read']);
		const writeOnly = await authorization({ client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', code_challenge: VERIFIER, code_challenge_method: 'S256', scope: 'write' });
		expect(!writeOnly.ok && 'redirect' in writeOnly && writeOnly.redirect).toContain('error=invalid_scope');
	});
});

describe('tokens', () => {
	it('gives tokens for a code once, with the PKCE verifier, and keeps the grant', async () => {
		const { clientId, code, body } = await connect();
		expect(body).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'read write' });
		const found = await readAccess(body.access_token, SECRET, ORIGIN);
		expect(found?.grant).toMatchObject({ email: 'anna@example.org', client: 'Claude', redirectHost: 'claude.ai' });
		expect(found?.scopes).toEqual(['read', 'write']);
		// The same code again: no second grant.
		const again = await exchange(form({ grant_type: 'authorization_code', code, client_id: clientId, code_verifier: VERIFIER }), SECRET, ORIGIN);
		expect(again).toMatchObject({ ok: false, error: 'invalid_grant' });
	});

	it('refuses a wrong verifier, another client, another address, and an old code', async () => {
		const clientId = await client();
		const other = await client({ client_name: 'Other', redirect_uris: ['https://other.example/cb'] });
		const code = await issueCode(await asked(clientId), 'anna@example.org', ['read'], SECRET);
		const tryWith = (values: Record<string, string>, now?: number) =>
			exchange(form({ grant_type: 'authorization_code', code, client_id: clientId, code_verifier: VERIFIER, ...values }), SECRET, ORIGIN, now);
		expect(await tryWith({ code_verifier: 'w'.repeat(50) })).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(await tryWith({ client_id: other })).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(await tryWith({ redirect_uri: 'https://claude.ai/other' })).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(await tryWith({}, Date.now() + 10 * 60_000)).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(await exchange(form({ grant_type: 'password' }), SECRET, ORIGIN)).toMatchObject({ ok: false, error: 'unsupported_grant_type' });
	});

	it('takes write only if the member left it ticked', async () => {
		const { body } = await connect(['read']);
		expect(body.scope).toBe('read');
		expect((await readAccess(body.access_token, SECRET, ORIGIN))?.scopes).toEqual(['read']);
	});

	it('rotates the refresh token, and ends the grant when a used one comes back', async () => {
		const { body } = await connect();
		const first = await exchange(form({ grant_type: 'refresh_token', refresh_token: body.refresh_token }), SECRET, ORIGIN);
		expect(first.ok).toBe(true);
		const next = (first as unknown as { body: { refresh_token: string; access_token: string } }).body;
		expect(next.refresh_token).not.toBe(body.refresh_token);
		// The old one again: a copy. Everything of this grant stops.
		expect(await exchange(form({ grant_type: 'refresh_token', refresh_token: body.refresh_token }), SECRET, ORIGIN)).toMatchObject({ ok: false, error: 'invalid_grant' });
		expect(await readAccess(next.access_token, SECRET, ORIGIN)).toBeNull();
		expect(await exchange(form({ grant_type: 'refresh_token', refresh_token: next.refresh_token }), SECRET, ORIGIN)).toMatchObject({ ok: false });
	});

	it('accepts an access token only for this endpoint, unexpired and signed by us', async () => {
		const { body } = await connect();
		expect(await readAccess(body.access_token, SECRET, 'https://other.example')).toBeNull();
		expect(await readAccess(body.access_token, SECRET, ORIGIN, Date.now() + 2 * 3600_000)).toBeNull();
		expect(await readAccess(body.access_token, 'y'.repeat(40), ORIGIN)).toBeNull();
		expect(await readAccess(body.refresh_token, SECRET, ORIGIN)).toBeNull();
		expect(await readAccess(null, SECRET, ORIGIN)).toBeNull();
	});

	it('ends the grant on revocation with either token, and on the member’s own disconnect', async () => {
		const one = await connect();
		await revoke(form({ token: one.body.access_token }), SECRET, ORIGIN);
		expect(await readAccess(one.body.access_token, SECRET, ORIGIN)).toBeNull();

		const two = await connect();
		await revoke(form({ token: two.body.refresh_token }), SECRET, ORIGIN);
		expect(await readAccess(two.body.access_token, SECRET, ORIGIN)).toBeNull();

		const three = await connect();
		const grant = (await readAccess(three.body.access_token, SECRET, ORIGIN))!.grant;
		await store.deleteGrant(grant.id, 'anna@example.org');
		expect(await readAccess(three.body.access_token, SECRET, ORIGIN)).toBeNull();
		// Unknown tokens are no error.
		await expect(revoke(form({ token: 'nonsense' }), SECRET, ORIGIN)).resolves.toBeUndefined();
	});
});
