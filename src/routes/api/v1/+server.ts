import { preflight } from '#lib/server/oauth/http.ts';
import { listTools } from '#lib/server/mcp/rest.ts';
import type { RequestHandler } from './$types';

/** The REST API for apps (docs/wiki/API.md): the tools this token may call. */
export const GET: RequestHandler = (event) => listTools(event);
export const OPTIONS: RequestHandler = preflight;
