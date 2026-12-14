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
});
