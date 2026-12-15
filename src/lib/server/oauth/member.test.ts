import { describe, expect, it } from 'vitest';
import type { AppAccess } from './member.ts';
import { fromPageTool, openToApps, PAGE_TOOL_HEADER, pageToolKey, sharedAppAccess, sharingAppAccess } from './member.ts';

describe('what apps may open with a token', () => {
	it('opens every page and action of the app', () => {
		expect(openToApps('/fahrten/abc', '')).toBe(true);
		expect(openToApps('/leihinstrumente/x', '?/lend')).toBe(true);
		expect(openToApps('/profil', '?/save')).toBe(true);
		expect(openToApps('/admin', '?/editMember')).toBe(true);
		expect(openToApps('/admin', '?/grant')).toBe(true);
	});

	it('keeps signing in, credentials and consent with the member, however the address is written', () => {
		for (const path of ['/anmelden', '/zugang', '/auth/passwort', '/oauth/authorize', '/antwort/t', '/mcp', '/%61nmelden']) expect(openToApps(path, '')).toBe(false);
		expect(openToApps('/profil', '?/password')).toBe(false);
		expect(openToApps('/profil/', '?/link')).toBe(false);
		expect(openToApps('/%70rofil', '?/appRevoke')).toBe(false);
		// SvelteKit takes the first key that starts with "/", wherever it is.
		expect(openToApps('/profil', '?x=1&/password')).toBe(false);
		expect(openToApps('/admin', '?/link')).toBe(false);
		// An invitation is a way in of its own.
		expect(openToApps('/admin', '?/invite')).toBe(false);
		expect(openToApps('/admin', '?/inviteRevoke')).toBe(false);
		// So is a new member or an approved request: whoever holds that address signs in.
		expect(openToApps('/admin', '?/addMember')).toBe(false);
		expect(openToApps('/admin/', '?/approve')).toBe(false);
		expect(openToApps('/profil', '?/feed')).toBe(false);
	});

	it('knows the page tools’ own requests by a key that never leaves the Worker', () => {
		const request = (key?: string) => new Request('https://noten.example/fahrten', { headers: key === undefined ? {} : { [PAGE_TOOL_HEADER]: key } });
		expect(fromPageTool(request(pageToolKey()))).toBe(true);
		expect(fromPageTool(request())).toBe(false);
		expect(fromPageTool(request('x'.repeat(pageToolKey().length)))).toBe(false);
	});

	it('gives a page tool’s request the access its call found, only while that call runs', async () => {
		const app = { email: 'anna@example.org', scopes: ['read'], client: 'Claude' } as unknown as AppAccess;
		const outer = new Request('https://noten.example/mcp', { headers: { authorization: 'Bearer t1' } });
		const inner = (token: string, key = pageToolKey()) => new Request('https://noten.example/fahrten', { headers: { authorization: `Bearer ${token}`, [PAGE_TOOL_HEADER]: key } });
		await sharingAppAccess(outer, app, async () => {
			expect(sharedAppAccess(inner('t1'))).toBe(app);
			// Another token, or a request that isn't the page tools' own, checks its token itself.
			expect(sharedAppAccess(inner('t2'))).toBeUndefined();
			expect(sharedAppAccess(inner('t1', 'nope'))).toBeUndefined();
		});
		expect(sharedAppAccess(inner('t1'))).toBeUndefined();
	});
});
