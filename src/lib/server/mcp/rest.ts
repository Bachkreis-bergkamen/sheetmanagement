import { json } from '../oauth/http.ts';
import { readOnly, sharingAppAccess, unauthorized } from '../oauth/member.ts';
import { oauthSetup } from '../oauth/oauth.ts';
import { runTool } from './server.ts';
import { describe, TOOLS, toolsFor, type Tool, type ToolContext } from './tools.ts';

/**
 * The REST API for apps (docs/wiki/API.md): the MCP server's tools as plain HTTP, with the same
 * OAuth bearer token. `handle` has turned the token into the member's access (locals.app) and
 * refused writes on a read-only connection; a session cookie counts for nothing here, so no page
 * can send these requests in a member's name.
 */

const API_VERSION = 1;

type Event = { locals: App.Locals; url: URL; fetch: typeof fetch };

/** The tool context of a request with a token, or the answer to give instead. */
function apiContext({ locals, url, fetch }: Event): { context: ToolContext } | { response: Response } {
	if (!oauthSetup()) return { response: new Response('Not found', { status: 404 }) };
	const app = locals.app;
	if (!app) return { response: unauthorized(url.origin, false) };
	return { context: { locals: { auth: 'on', access: app.access }, email: app.email, origin: url.origin, scopes: app.scopes, fetch } };
}

/** GET /api/v1: what this connection may call. */
export function listTools(event: Event): Response {
	const found = apiContext(event);
	if ('response' in found) return found.response;
	const tools = toolsFor(found.context.scopes, found.context.locals.access).map((tool) => ({ ...describe(tool), method: tool.scope === 'read' ? 'GET' : 'POST', url: `${event.url.origin}/api/v1/${tool.name}` }));
	return json({ version: API_VERSION, member: found.context.email, scopes: found.context.scopes, tools });
}

/** A query's values as the tool's arguments: numbers, true/false, JSON objects and lists by the schema. */
export function argsFromQuery(tool: Tool, query: URLSearchParams): Record<string, unknown> | string {
	const args: Record<string, unknown> = {};
	for (const [key, value] of query) {
		const property = tool.inputSchema.properties[key] as { type?: string } | undefined;
		if (!property) return `Unknown argument "${key}".`;
		if (property.type === 'integer' || property.type === 'number') {
			const number = Number(value);
			args[key] = value.trim() !== '' && Number.isFinite(number) ? number : value;
		} else if (property.type === 'boolean') {
			args[key] = value === 'true' || value === '1' ? true : value === 'false' || value === '0' ? false : value;
		} else if (property.type === 'object' || property.type === 'array') {
			try {
				args[key] = JSON.parse(value);
			} catch {
				return `"${key}" must be JSON.`;
			}
		} else args[key] = value;
	}
	return args;
}

/** One tool call: GET with the arguments in the query (read tools), POST with a JSON object. */
export async function callTool(event: Event & { request: Request; params: { tool: string } }): Promise<Response> {
	const found = apiContext(event);
	if ('response' in found) return found.response;
	const { context } = found;
	const tool = TOOLS.find((candidate) => candidate.name === event.params.tool);
	if (!tool || !toolsFor(['read', 'write'], context.locals.access).includes(tool)) return json({ error: 'not_found', message: `No tool "${event.params.tool}". GET /api/v1 lists them.` }, 404);
	if (tool.scope === 'write' && !context.scopes.includes('write')) return readOnly(event.url.origin);

	let args: Record<string, unknown>;
	if (event.request.method === 'GET') {
		if (tool.scope === 'write') return json({ error: 'method_not_allowed', message: `${tool.name} changes data: send it as POST.` }, 405, { allow: 'POST' });
		const parsed = argsFromQuery(tool, event.url.searchParams);
		if (typeof parsed === 'string') return json({ error: 'invalid_request', message: parsed }, 400);
		args = parsed;
	} else {
		const body = (await event.request.text()).slice(0, 64 * 1024 + 1);
		if (body.length > 64 * 1024) return json({ error: 'invalid_request', message: 'The request is too large.' }, 413);
		try {
			args = body.trim() ? JSON.parse(body) : {};
		} catch {
			return json({ error: 'invalid_request', message: 'The body must be a JSON object of the tool’s arguments.' }, 400);
		}
		if (!args || typeof args !== 'object' || Array.isArray(args)) return json({ error: 'invalid_request', message: 'The body must be a JSON object of the tool’s arguments.' }, 400);
	}
	const result = await sharingAppAccess(event.request, event.locals.app!, () => runTool(tool, args, context, `/api/v1/${tool.name}`));
	if (!result.ok) return json({ error: result.ours ? 'server_error' : 'invalid_request', message: result.message }, result.ours ? 500 : 400);
	return json(result.value);
}
