import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, type Cookies } from '@sveltejs/kit';
import { buildAccessList, type Access } from '#lib/access/access.ts';

/** Who is signed in, and with what: sessions from cookies, checked against the sheet and the accounts. */

const env: Record<string, string | undefined> = {};
vi.mock('../env.ts', () => ({ appEnv: () => env, isDemo: () => false }));
const readAccessList = vi.fn();
vi.mock('../repertoire.ts', () => ({ readAccessList: () => readAccessList() }));
const accountOf = vi.fn();
vi.mock('../db/index.ts', () => ({ getStore: () => ({ accountOf }) }));

const { accessForEmail, accessFromCookies, authConfig, requireAdminWhenSignInIsOn, requireRight, SESSION_COOKIE, startSession } = await import('./index.ts');

const SECRET = 's'.repeat(32);
const ADMIN = 'vera@example.org';

const list = buildAccessList({
	members: [
		['E-Mail', 'Name', 'Instrument', 'Gruppen', 'Link-Version'],
		['Mia@Example.org', 'Mia Beispiel', 'Geige', '', '2']
	]
});

function cookieJar(): Cookies {
	const jar = new Map<string, string>();
	return {
		get: (name: string) => jar.get(name),
		getAll: () => [...jar].map(([name, value]) => ({ name, value })),
		set: (name: string, value: string) => void jar.set(name, value),
		delete: (name: string) => void jar.delete(name),
		serialize: () => ''
	} as unknown as Cookies;
}

/** Signs someone in the way the sign-in pages do, and gives back the cookies their browser would send. */
async function signedIn(session: { email: string; name: string; link?: number; pw?: string }) {
	const cookies = cookieJar();
	await startSession(cookies, SECRET, session);
	return cookies;
}

function signInOn() {
	for (const key of Object.keys(env)) delete env[key];
	Object.assign(env, { GOOGLE_OAUTH_CLIENT_ID: 'id', GOOGLE_OAUTH_CLIENT_SECRET: 'secret', SESSION_SECRET: SECRET, BOOTSTRAP_ADMINS: ADMIN });
	const auth = authConfig();
	if (auth.mode !== 'on') throw new Error('sign-in should be on');
	return auth;
}

beforeEach(() => {
	readAccessList.mockReset().mockResolvedValue({ list, failed: false });
	accountOf.mockReset();
});

describe('authConfig', () => {
	it('stays off until sign-in is set up, and FORCE_AUTH=false turns it off again', () => {
		for (const key of Object.keys(env)) delete env[key];
		expect(authConfig()).toEqual({ mode: 'off', reason: 'not-configured' });
		Object.assign(env, { GOOGLE_OAUTH_CLIENT_ID: 'id', FORCE_AUTH: 'false' });
		expect(authConfig()).toEqual({ mode: 'off', reason: 'disabled' });
	});

	it('names what is missing, and takes a session secret that is too short as none (#449)', () => {
		for (const key of Object.keys(env)) delete env[key];
		Object.assign(env, { GOOGLE_OAUTH_CLIENT_ID: 'id', SESSION_SECRET: 'kurz' });
		const auth = authConfig();
		expect(auth).toMatchObject({ mode: 'on', google: true, sessionSecret: '', bootstrapAdmins: [] });
		expect(auth.mode === 'on' && auth.problems).toHaveLength(3); // client secret, session secret, admins
		expect(signInOn().problems).toEqual([]);
	});

	it('refuses an OpenID issuer that is not https, and lists its missing settings', () => {
		for (const key of Object.keys(env)) delete env[key];
		Object.assign(env, { OIDC_ISSUER: 'http://login.schule.example', SESSION_SECRET: SECRET, BOOTSTRAP_ADMINS: ADMIN });
		const auth = authConfig();
		expect(auth).toMatchObject({ mode: 'on', google: false, oidc: { issuer: 'http://login.schule.example' } });
		expect(auth.mode === 'on' && auth.problems).toHaveLength(3); // https, client id, client secret
	});
});

describe('accessFromCookies', () => {
	it('lets everyone view and nobody change anything while sign-in is off', async () => {
		const access = await accessFromCookies(cookieJar(), { mode: 'off', reason: 'not-configured' });
		expect(access).toMatchObject({ user: null, member: true });
		expect([...access.rights]).toEqual(['ansehen']);
	});

	it('knows nobody without a cookie or with a forged one', async () => {
		const auth = signInOn();
		expect(await accessFromCookies(cookieJar(), auth)).toMatchObject({ user: null, member: false });
		const forged = cookieJar();
		forged.set(SESSION_COOKIE, 'eyJlbWFpbCI6InZlcmFAZXhhbXBsZS5vcmcifQ.fake', { path: '/' });
		expect(await accessFromCookies(forged, auth)).toMatchObject({ user: null, member: false });
	});

	it('finds a signed-in member in the sheet, whatever the case of their address', async () => {
		const access = await accessFromCookies(await signedIn({ email: 'mia@example.org', name: 'Mia' }), signInOn());
		expect(access).toMatchObject({ user: { email: 'mia@example.org' }, member: true });
		expect(access.rights.has('ansehen')).toBe(true);
	});

	it('lets someone signed in but not in the sheet in, without being a member', async () => {
		const access = await accessFromCookies(await signedIn({ email: 'fremd@example.org', name: 'Fremd' }), signInOn());
		expect(access).toMatchObject({ user: { email: 'fremd@example.org' }, member: false });
	});

	it('says "unavailable", not "no access", while the sheet cannot be read', async () => {
		readAccessList.mockResolvedValue({ list: null, failed: true });
		const access = await accessFromCookies(await signedIn({ email: 'mia@example.org', name: 'Mia' }), signInOn());
		expect(access).toMatchObject({ user: { email: 'mia@example.org' }, unavailable: true });
	});

	it('keeps bootstrap admins in without reading the sheet, so a broken sheet cannot lock them out', async () => {
		readAccessList.mockResolvedValue({ list: null, failed: true });
		const access = await accessFromCookies(await signedIn({ email: ADMIN, name: 'Vera' }), signInOn());
		expect(access).toMatchObject({ bootstrapAdmin: true, member: true });
		expect(access.rights.has('mitglieder.verwalten')).toBe(true);
		expect(readAccessList).not.toHaveBeenCalled();
	});

	it('ends a password session once the password changes', async () => {
		const auth = signInOn();
		const cookies = await signedIn({ email: 'mia@example.org', name: 'Mia', pw: 'stamp-1' });
		accountOf.mockResolvedValue({ email: 'mia@example.org', passwordHash: 'h', stamp: 'stamp-1' });
		expect(await accessFromCookies(cookies, auth)).toMatchObject({ member: true });
		accountOf.mockResolvedValue({ email: 'mia@example.org', passwordHash: 'h2', stamp: 'stamp-2' });
		expect(await accessFromCookies(cookies, auth)).toMatchObject({ user: null, member: false });
		accountOf.mockResolvedValue(null);
		expect(await accessFromCookies(cookies, auth)).toMatchObject({ user: null });
		// The accounts can't be read: unknown, not signed out.
		accountOf.mockRejectedValue(new Error('D1 down'));
		expect(await accessFromCookies(cookies, auth)).toMatchObject({ user: { email: 'mia@example.org' }, unavailable: true });
	});

	it('ends an access-link session once a newer link is sent', async () => {
		const auth = signInOn();
		const current = await accessFromCookies(await signedIn({ email: 'mia@example.org', name: 'Mia', link: 2 }), auth);
		expect(current).toMatchObject({ member: true, viaLink: true });
		const old = await accessFromCookies(await signedIn({ email: 'mia@example.org', name: 'Mia', link: 1 }), auth);
		expect(old).toMatchObject({ user: null, member: false });
		// Someone removed from the sheet can't go on with their link either.
		const removed = await accessFromCookies(await signedIn({ email: 'weg@example.org', name: 'Weg', link: 2 }), auth);
		expect(removed).toMatchObject({ user: null });
	});
});

describe('accessForEmail (apps connected over OAuth)', () => {
	it('gives a member their rights and a removed member none, looked up each time', async () => {
		const auth = signInOn();
		expect(await accessForEmail(' MIA@example.org ', auth)).toMatchObject({ user: { email: 'mia@example.org', name: 'Mia Beispiel' }, member: true });
		expect(await accessForEmail('weg@example.org', auth)).toMatchObject({ member: false });
		readAccessList.mockResolvedValue({ list: null, failed: true });
		expect(await accessForEmail('mia@example.org', auth)).toMatchObject({ unavailable: true });
		expect(await accessForEmail(ADMIN, auth)).toMatchObject({ bootstrapAdmin: true });
	});
});

describe('requireRight', () => {
	const locals = (access: Partial<Access>, auth: 'on' | 'off' = 'on') =>
		({ auth, access: { user: null, member: false, bootstrapAdmin: false, rights: new Set(), ...access } }) as unknown as App.Locals;
	const status = (run: () => void) => {
		try {
			run();
			return 'passes';
		} catch (error) {
			if (isHttpError(error)) return error.status;
			throw error;
		}
	};

	it('passes with the right, 401 for nobody signed in, 403 for someone without it', () => {
		expect(status(() => requireRight(locals({ rights: new Set(['stuecke.bearbeiten']) }), 'stuecke.bearbeiten'))).toBe('passes');
		expect(status(() => requireRight(locals({}), 'stuecke.bearbeiten'))).toBe(401);
		expect(status(() => requireRight(locals({ user: { email: 'mia@example.org', name: 'Mia' } }), 'stuecke.bearbeiten'))).toBe(403);
		// Sign-in off: nobody is signed in, and still nobody may change anything.
		expect(status(() => requireRight(locals({}, 'off'), 'stuecke.bearbeiten'))).toBe(403);
	});

	it('leaves the setup pages open while sign-in is off, for admins afterwards', () => {
		expect(status(() => requireAdminWhenSignInIsOn(locals({}, 'off')))).toBe('passes');
		expect(status(() => requireAdminWhenSignInIsOn(locals({ user: { email: 'mia@example.org', name: 'Mia' } })))).toBe(403);
		expect(status(() => requireAdminWhenSignInIsOn(locals({ rights: new Set(['mitglieder.verwalten']) })))).toBe('passes');
	});
});
