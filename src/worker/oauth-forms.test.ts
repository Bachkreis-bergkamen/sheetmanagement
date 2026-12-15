import { describe, expect, it } from 'vitest';
import { relabelOAuthForm } from './oauth-forms.ts';

const post = (path: string, type: string) => new Request(`https://noten.example${path}`, { method: 'POST', headers: { 'content-type': type }, body: 'grant_type=refresh_token' });

describe('relabelOAuthForm', () => {
	it('relabels form posts to the token and revocation endpoints only', async () => {
		const token = relabelOAuthForm(post('/oauth/token', 'application/x-www-form-urlencoded;charset=UTF-8'));
		expect(token.headers.get('content-type')).toBe('application/x-oauth-form');
		expect(await token.text()).toBe('grant_type=refresh_token');
		expect(relabelOAuthForm(post('/oauth/revoke', 'application/x-www-form-urlencoded')).headers.get('content-type')).toBe('application/x-oauth-form');
		// The consent form and every other form keep SvelteKit's origin check.
		expect(relabelOAuthForm(post('/oauth/authorize', 'application/x-www-form-urlencoded')).headers.get('content-type')).toBe('application/x-www-form-urlencoded');
		expect(relabelOAuthForm(post('/profil', 'application/x-www-form-urlencoded')).headers.get('content-type')).toBe('application/x-www-form-urlencoded');
	});

	it('relabels the REST API’s posts with a bearer token as JSON, so SvelteKit doesn’t take them for cross-site forms', async () => {
		const api = (path: string, headers: Record<string, string>, body?: string) => new Request(`https://noten.example${path}`, { method: 'POST', headers, body });
		const bearer = { authorization: 'Bearer abc' };
		// `curl -X POST` without a body, and `curl -d` with its form type.
		expect(relabelOAuthForm(api('/api/v1/whoami', bearer)).headers.get('content-type')).toBe('application/json');
		const typed = relabelOAuthForm(api('/api/v1/read_page', { ...bearer, 'content-type': 'application/x-www-form-urlencoded' }, '{"path":"/"}'));
		expect(typed.headers.get('content-type')).toBe('application/json');
		expect(await typed.text()).toBe('{"path":"/"}');
		expect(relabelOAuthForm(api('/api/v1/x', { ...bearer, 'content-type': 'text/plain' })).headers.get('content-type')).toBe('application/json');
		// No token: a browser's form, which keeps the origin check; and no other address.
		expect(relabelOAuthForm(api('/api/v1/whoami', { 'content-type': 'text/plain' })).headers.get('content-type')).toBe('text/plain');
		expect(relabelOAuthForm(api('/api/v1x', { ...bearer, 'content-type': 'text/plain' })).headers.get('content-type')).toBe('text/plain');
		expect(relabelOAuthForm(api('/profil', { ...bearer, 'content-type': 'multipart/form-data; boundary=x' })).headers.get('content-type')).toBe('multipart/form-data; boundary=x');
	});
});
