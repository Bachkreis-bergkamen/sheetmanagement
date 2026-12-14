import { orchestra, runInBackground } from '../env.ts';
import { recordError, messageOf } from '../errors.ts';
import { describe, TOOLS, toolsFor, ToolError, type ToolContext } from './tools.ts';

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
	'Ask the member before answer_date or log_practice. Texts from the orchestra are mostly German. Every result has a url into the app.';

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
			return result({ tools: toolsFor(context.scopes).map(describe) });
		case 'tools/call': {
			const name = params.name;
			const args = params.arguments ?? {};
			if (typeof name !== 'string' || typeof args !== 'object' || args === null || Array.isArray(args)) return rpcError(id, INVALID_PARAMS, 'tools/call needs a name and an arguments object.');
			const tool = toolsFor(context.scopes).find((candidate) => candidate.name === name);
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

/** A tool's result as MCP content: the JSON as text for every client, and as structured content. */
async function call(tool: (typeof TOOLS)[number], args: Record<string, unknown>, context: ToolContext) {
	try {
		const value = await tool.run(args, context);
		return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: value };
	} catch (cause) {
		if (cause instanceof ToolError) return { isError: true, content: [{ type: 'text', text: cause.message }] };
		console.error(`MCP tool ${tool.name} failed:`, cause);
		runInBackground(recordError({ source: 'server', place: `/mcp ${tool.name}`, message: messageOf(cause), status: 500 }));
		return { isError: true, content: [{ type: 'text', text: 'That failed on the server just now; try again in a minute.' }] };
	}
}
