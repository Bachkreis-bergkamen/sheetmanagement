import { orchestra } from '#lib/server/env.ts';
import { oauthSetup, protectedResourceMetadata } from '#lib/server/oauth/oauth.ts';
import { json, notHere, preflight } from '#lib/server/oauth/http.ts';
import type { RequestHandler } from './$types';

/** RFC 9728 metadata for /mcp (docs/wiki/MCP.md): at the root and at /.well-known/oauth-protected-resource/mcp. */
export const GET: RequestHandler = ({ url }) =>
	oauthSetup() ? json(protectedResourceMetadata(url.origin, orchestra().name), 200, { 'cache-control': 'public, max-age=3600' }) : notHere();
export const OPTIONS: RequestHandler = preflight;
