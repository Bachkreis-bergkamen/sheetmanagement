import { error, fail, redirect } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { issueCode, oauthSetup, readAuthorization, redirectHost, redirectWith, type Scope } from '#lib/server/oauth/oauth.ts';
import type { Actions, PageServerLoad } from './$types';

/**
 * The consent for an app that connects over MCP (docs/wiki/MCP.md). `handle` has made sure a
 * member is signed in (gate.ts), and sent parent accounts to their own area. The form posts to
 * this same address, so the request is read and checked again from the query on submit. Its
 * redirects go to the app, outside: only to an address the app registered (redirectAllowed).
 */

async function check(url: URL) {
	const setup = oauthSetup();
	if (!setup) error(404, t.error.notFound);
	return { setup, check: await readAuthorization(url.searchParams, setup.secret, url.origin) };
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const { check: found } = await check(url);
	if (!found.ok && 'redirect' in found) redirect(303, found.redirect, { external: true });
	const user = locals.access.user!;
	const who = user.name && user.name !== user.email ? `${user.name} (${user.email})` : user.email;
	if (!found.ok) return { problem: found.shown === 'client' ? t.mcp.consent.badClient : t.mcp.consent.badRedirect, who };
	const { client, redirectUri, scopes } = found.request;
	return { problem: null, who, app: client.name, host: redirectHost(redirectUri), asksWrite: scopes.includes('write') };
};

export const actions: Actions = {
	default: async ({ url, request, locals }) => {
		const { setup, check: found } = await check(url);
		if (!found.ok) return fail(400, { failed: true });
		const { request: asked } = found;
		const data = await request.formData();
		if (data.get('decision') !== 'allow') {
			redirect(303, redirectWith(asked.redirectUri, { error: 'access_denied', error_description: 'The member cancelled.', state: asked.state, iss: url.origin }), { external: true });
		}
		// Writing only if the app asked and the member left the tick.
		const scopes: Scope[] = asked.scopes.includes('write') && data.get('write') === 'on' ? ['read', 'write'] : ['read'];
		const code = await issueCode(asked, locals.access.user!.email, scopes, setup.secret);
		redirect(303, redirectWith(asked.redirectUri, { code, state: asked.state, iss: url.origin }), { external: true });
	}
};
