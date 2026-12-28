import { orchestra, runInBackground } from '../env.ts';
import { recordError, messageOf } from '../errors.ts';
import { describe, TOOLS, toolsFor, ToolError, WithPictures, type Tool, type ToolContext } from './tools.ts';

/**
 * The MCP server (docs/wiki/MCP.md): JSON-RPC 2.0 over Streamable HTTP, stateless. Every POST
 * carries one message and gets one JSON answer; there are no sessions and no server-sent
 * events, since every tool answers at once. Tools only: no resources, prompts or sampling.
 */

/** Newest first; an unknown version asked for gets the newest. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;

type Id = string | number | null;
export interface JsonRpcRequest {
	jsonrpc: '2.0';
	id?: Id;
	method: string;
	params?: Record<string, unknown>;
}

export type JsonRpcResponse = { jsonrpc: '2.0'; id: Id; result: unknown } | { jsonrpc: '2.0'; id: Id; error: { code: number; message: string; data?: unknown } };

export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

/** A write tool called on a read-only connection: the endpoint answers 403 so the app can ask for more. */
export class ScopeError extends Error {}

export const rpcError = (id: Id, code: number, message: string): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

function isRequest(message: unknown): message is JsonRpcRequest {
	if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
	const { jsonrpc, method, id, params } = message as Record<string, unknown>;
	return (
		jsonrpc === '2.0' &&
		typeof method === 'string' &&
		(id === undefined || id === null || typeof id === 'string' || typeof id === 'number') &&
		(params === undefined || (typeof params === 'object' && params !== null && !Array.isArray(params)))
	);
}

const instructions = (name: string) =>
	`The sheet music and concert app of ${name}. You act as one member: you see what they see and nothing more. ` +
	'Start with whoami. Use search to find pieces and concerts, get_piece and get_concert for details, list_dates for rehearsals and concerts. ' +
	'Everything else the app does (trips, lending instruments, Dienste, polls, photos, Kummerkasten, tickets, attendance, programmes, admin) goes through its pages: ' +
	'list_pages shows the areas this member may use, read_page reads one (with forms: true also its forms), submit_form sends a form as the page does. ' +
	'Ask the member before answer_date, log_practice or submit_form, and say what will change. Texts from the orchestra are mostly German. Every result has a url into the app.';

/** One message in, one answer out; null for a notification or a response, which get none. */
export async function handleMessage(message: unknown, context: ToolContext): Promise<JsonRpcResponse | null> {
	if (!isRequest(message)) {
		// A client's answer to a request of ours: we send none, so there's nothing to do.
		const record = message as Record<string, unknown> | null;
		if (record && typeof record === 'object' && ('result' in record || 'error' in record)) return null;
		return rpcError((record as { id?: Id } | null)?.id ?? null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 request.');
	}
	if (message.id === undefined) return null;
	const { id, method, params = {} } = message;
	const result = (value: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, result: value });

	switch (method) {
		case 'initialize': {
			const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
			return result({
				protocolVersion: (PROTOCOL_VERSIONS as readonly string[]).includes(asked) ? asked : PROTOCOL_VERSIONS[0],
				capabilities: { tools: { listChanged: false } },
				serverInfo: { name: 'sheetmanagement', title: `${orchestra().name} · Noten`, version: __APP_VERSION__, websiteUrl: context.origin },
				instructions: instructions(orchestra().name)
			});
		}
		case 'ping':
			return result({});
		case 'tools/list':
			return result({ tools: toolsFor(context.scopes, context.locals.access).map(describe) });
		case 'tools/call': {
			const name = params.name;
			const args = params.arguments ?? {};
			if (typeof name !== 'string' || typeof args !== 'object' || args === null || Array.isArray(args)) return rpcError(id, INVALID_PARAMS, 'tools/call needs a name and an arguments object.');
			const tool = toolsFor(context.scopes, context.locals.access).find((candidate) => candidate.name === name);
			if (!tool) {
				if (TOOLS.some((candidate) => candidate.name === name && candidate.scope === 'write') && !context.scopes.includes('write')) throw new ScopeError(name);
				return rpcError(id, INVALID_PARAMS, `Unknown tool: ${name}`);
			}
			return result(await call(tool, args as Record<string, unknown>, context));
		}
		default:
			return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${method}`);
	}
}

/**
 * Runs a tool for MCP and for the REST API: its value, or the message to give. A ToolError is
 * the model's or client's to fix and isn't logged; anything else is the server's and is.
 */
export async function runTool(tool: Tool, args: Record<string, unknown>, context: ToolContext, place = `/mcp ${tool.name}`): Promise<{ ok: true; value: object } | { ok: false; message: string; ours: boolean }> {
	try {
		return { ok: true, value: await tool.run(args, context) };
	} catch (cause) {
		if (cause instanceof ToolError) return { ok: false, message: cause.message, ours: false };
		console.error(`Tool ${tool.name} failed:`, cause);
		runInBackground(recordError({ source: 'server', place, message: messageOf(cause), status: 500 }));
		return { ok: false, message: 'That failed on the server just now; try again in a minute.', ours: true };
	}
}

/** A tool's result as MCP content: the JSON as text for every client, and as structured content; or with its pictures. */
async function call(tool: Tool, args: Record<string, unknown>, context: ToolContext) {
	const result = await runTool(tool, args, context);
	if (!result.ok) return { isError: true, content: [{ type: 'text', text: result.message }] };
	if (result.value instanceof WithPictures) {
		const { value, pictures } = result.value;
		// No structured content here: clients that prefer it would leave out the pictures.
		return { content: [{ type: 'text', text: JSON.stringify(value) }, ...pictures.flatMap(({ about, type, data }) => [{ type: 'text', text: JSON.stringify(about) }, { type: 'image', data, mimeType: type }])] };
	}
	return { content: [{ type: 'text', text: JSON.stringify(result.value) }], structuredContent: result.value };
}
