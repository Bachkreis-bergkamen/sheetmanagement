import { describe, expect, it, vi } from 'vitest';
import type { Access } from '#lib/access/access.ts';

vi.mock('../env.ts', async (original) => ({
	...(await original<object>()),
	orchestra: () => ({ name: 'Musterorchester' }),
	isOn: (feature: string) => feature === 'signups',
	runInBackground: () => {}
}));
vi.mock('../errors.ts', () => ({ recordError: async () => {}, messageOf: String }));
vi.mock('../repertoire.ts', () => ({
	getAccessList: async () => ({ membersByEmail: new Map([['anna@example.org', { name: 'Anna', instrument: 'Bratsche', orchestras: ['A'], groups: [] }]]) }),
	getPieceNotes: async () => ({ notes: [] })
}));

const { handleMessage, ScopeError } = await import('./server.ts');

const access: Access = { user: { email: 'anna@example.org', name: 'Anna' }, member: true, bootstrapAdmin: false, rights: new Set(['ansehen']) };
const context = (scopes: ('read' | 'write')[] = ['read', 'write']) => ({ locals: { auth: 'on' as const, access }, email: 'anna@example.org', origin: 'https://noten.example', scopes });
const call = (method: string, params?: object, scopes?: ('read' | 'write')[]) => handleMessage({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }, context(scopes));

describe('the MCP server', () => {
	it('initializes with the version the client asks for, or the newest', async () => {
		expect(await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).toMatchObject({
			id: 1,
			result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'sheetmanagement' } }
		});
		expect(await call('initialize', { protocolVersion: '1999-01-01' })).toMatchObject({ result: { protocolVersion: '2025-11-25' } });
		expect(await call('ping')).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
	});

	it('answers no notification and no response, and refuses what isn’t JSON-RPC', async () => {
		expect(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, context())).toBeNull();
		expect(await handleMessage({ jsonrpc: '2.0', id: 9, result: {} }, context())).toBeNull();
		expect(await handleMessage({ hello: 'world' }, context())).toMatchObject({ error: { code: -32600 } });
		expect(await call('resources/list')).toMatchObject({ error: { code: -32601 } });
	});

	it('lists write tools only for a connection that may write, and only with their feature on', async () => {
		const names = async (scopes: ('read' | 'write')[]) => ((await call('tools/list', {}, scopes)) as { result: { tools: { name: string }[] } }).result.tools.map((tool) => tool.name);
		expect(await names(['read'])).toEqual(['whoami', 'search', 'get_piece', 'list_dates', 'get_concert']);
		expect(await names(['read', 'write'])).toEqual(['whoami', 'search', 'get_piece', 'list_dates', 'get_concert', 'answer_date', 'log_practice']);
		const list = (await call('tools/list')) as { result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } };
		expect(list.result.tools.find((tool) => tool.name === 'search')?.annotations.readOnlyHint).toBe(true);
		expect(list.result.tools.find((tool) => tool.name === 'answer_date')?.annotations.readOnlyHint).toBe(false);
	});

	it('runs a tool as the member, and says what’s wrong with the arguments', async () => {
		expect(await call('tools/call', { name: 'whoami', arguments: {} })).toMatchObject({
			result: { structuredContent: { name: 'Anna', instruments: 'Bratsche', orchestras: ['A'], connectionMay: ['read', 'write'] } }
		});
		expect(await call('tools/call', { name: 'log_practice', arguments: { minutes: 0 } })).toMatchObject({ result: { isError: true, content: [{ text: expect.stringContaining('minutes') }] } });
		expect(await call('tools/call', { name: 'nope', arguments: {} })).toMatchObject({ error: { code: -32602 } });
		expect(await call('tools/call', { name: 'whoami', arguments: [] })).toMatchObject({ error: { code: -32602 } });
	});

	it('turns a write on a read-only connection into a scope error, for the endpoint’s 403', async () => {
		await expect(call('tools/call', { name: 'answer_date', arguments: { id: 'x', answer: 'yes' } }, ['read'])).rejects.toBeInstanceOf(ScopeError);
	});
});
