import { authorizationServerMetadata, oauthSetup } from '#lib/server/oauth/oauth.ts';
import { json, notHere, preflight } from '#lib/server/oauth/http.ts';
import type { RequestHandler } from './$types';

/** RFC 8414 metadata (docs/wiki/MCP.md); under any path, as clients try the MCP endpoint's too. */
export const GET: RequestHandler = ({ url }) => (oauthSetup() ? json(authorizationServerMetadata(url.origin), 200, { 'cache-control': 'public, max-age=3600' }) : notHere());
export const OPTIONS: RequestHandler = preflight;
