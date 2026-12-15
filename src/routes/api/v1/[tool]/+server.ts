import { preflight } from '#lib/server/oauth/http.ts';
import { callTool } from '#lib/server/mcp/rest.ts';
import type { RequestHandler } from './$types';

/** One tool of the REST API (docs/wiki/API.md): GET for reading tools, POST with JSON for every tool. */
export const GET: RequestHandler = (event) => callTool(event);
export const POST: RequestHandler = (event) => callTool(event);
export const OPTIONS: RequestHandler = preflight;
