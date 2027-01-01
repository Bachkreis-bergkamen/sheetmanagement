import { describe, expect, it, vi } from 'vitest';
import { stringify } from 'devalue';
import type { Access } from '#lib/access/access.ts';

vi.mock('../env.ts', async (original) => ({
	...(await original<object>()),
	orchestra: () => ({ name: 'Musterorchester' }),
	isOn: (feature: string) => feature === 'signups' || feature === 'trips',
	runInBackground: () => {}
}));
vi.mock('../errors.ts', () => ({ recordError: async () => {}, messageOf: String }));
vi.mock('../repertoire.ts', () => ({
	getAccessList: async () => ({ membersByEmail: new Map([['anna@example.org', { name: 'Anna', instrument: 'Bratsche', orchestras: ['A'], groups: [] }]]) }),
	getPieceNotes: async () => ({ notes: [] })
}));

vi.mock('../part-splits.ts', () => ({
	splitsEnabled: () => true,
	nextSheets: async () => ({ left: 3, notPrepared: 0, files: [{ about: { file: 'f1', pages: 2 }, sheet: { bytes: new Uint8Array([1, 2, 3]), type: 'image/webp' } }] }),
	proposeSplits: async (files: unknown[]) => ({ proposed: files.length })
}));

const { FolderError, beginUpload } = vi.hoisted(() => {
	class FolderError extends Error {}
	const beginUpload = vi.fn(async (_locals: unknown, _piece: string, file: { revise?: string }, _origin: string) => {
		if (file.revise !== 'tuba') throw new FolderError('Diese Datei gibt es nicht.');
		return { url: 'https://upload.example/1', name: 'Egmont - Tuba.pdf' };
	});
	return { FolderError, beginUpload };
});
vi.mock('../piece-folder.ts', () => ({
	FolderError,
	beginUpload,
	liveBoard: async () => ({ slots: [], loose: [{ id: 'tuba', fileName: 'Egmont - Tuba.pdf', straightened: true }] })
}));

const { handleMessage, ScopeError } = await import('./server.ts');

const access: Access = { user: { email: 'anna@example.org', name: 'Anna' }, member: true, bootstrapAdmin: false, rights: new Set(['ansehen', 'fahrten.bearbeiten']) };

/** The app's pages as SvelteKit answers them: a trip's data, its form, and its actions. */
const sent: Request[] = [];
const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(input, init);
	sent.push(request);
	const url = new URL(request.url);
	const data = (value: unknown) => `{"type":"data","data":${stringify(value)},"uses":{}}`;
	if (url.pathname === '/fahrten/t1/__data.json') {
		return new Response(`{"type":"data","nodes":[${data({ menu: 'frame' })},${data({ trip: { title: 'Probenfahrt', from: new Date('2027-03-01T00:00:00Z'), going: new Set(['Anna']) } })}]}\n`, {
			headers: { 'content-type': 'application/json' }
		});
	}
	if (url.pathname === '/fahrten/t1') {
		if (request.method === 'GET') return new Response('<h2>Anmeldung</h2><form method="POST" action="?/signUp"><input type="hidden" name="trip" value="t1"><button>Anmelden</button></form>', { headers: { 'content-type': 'text/html' } });
		const action = url.search;
		const form = await request.formData();
		if (action === '?/signUp' && form.get('trip') === 't1') return Response.json({ type: 'success', status: 200, data: stringify({ saved: 'Angemeldet' }) });
		if (action === '?/remove') return Response.json({ type: 'redirect', status: 303, location: '/fahrten' });
		return Response.json({ type: 'failure', status: 400, data: stringify({ message: 'Bitte die Fahrt angeben.' }) });
	}
	if (url.pathname === '/admin/__data.json') return new Response('Forbidden', { status: 403 });
	// handle's own refusal while the member list can't be read: OAuth JSON, not SvelteKit's data.
	if (url.pathname === '/kalender/__data.json') {
		return Response.json({ error: 'temporarily_unavailable', error_description: 'The member list can’t be read just now; try again in a minute.' }, { status: 503 });
	}
	return new Response('Not found', { status: 404 });
}) as typeof globalThis.fetch;

const context = (scopes: ('read' | 'write')[] = ['read', 'write']) => ({ locals: { auth: 'on' as const, access }, email: 'anna@example.org', origin: 'https://noten.example', scopes, fetch });
const call = (method: string, params?: object, scopes?: ('read' | 'write')[]) => handleMessage({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }, context(scopes));
const tool = async (name: string, args: object) => ((await call('tools/call', { name, arguments: args })) as { result: { isError?: true; structuredContent?: unknown; content: { text: string }[] } }).result;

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
		expect(await names(['read'])).toEqual(['whoami', 'search', 'get_piece', 'list_dates', 'get_concert', 'list_pages', 'read_page']);
		expect(await names(['read', 'write'])).toEqual(['whoami', 'search', 'get_piece', 'list_dates', 'get_concert', 'list_pages', 'read_page', 'answer_date', 'log_practice', 'submit_form', 'save_trips']);
		const list = (await call('tools/list')) as { result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] } };
		expect(list.result.tools.find((tool) => tool.name === 'search')?.annotations.readOnlyHint).toBe(true);
		expect(list.result.tools.find((tool) => tool.name === 'answer_date')?.annotations.readOnlyHint).toBe(false);
	});

	it('lists the tools for the pieces’ gaps only with the right to edit pieces', async () => {
		const editor = { ...access, rights: new Set([...access.rights, 'stuecke.bearbeiten' as const]) };
		const answer = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ...context(['read']), locals: { auth: 'on', access: editor } })) as { result: { tools: { name: string }[] } };
		expect(answer.result.tools.map((each) => each.name).slice(-3)).toEqual(['piece_gaps', 'find_recordings', 'title_pages']);
		expect(await call('tools/call', { name: 'fill_pieces', arguments: { pieces: [] } })).toMatchObject({ error: { code: -32602 } });
	});

	it('lists the tools for the orchestra’s past by their rights, and checks each entry’s fields', async () => {
		const as = (method: string, params?: object) =>
			handleMessage({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) }, { ...context(), locals: { auth: 'on', access: { ...access, rights: new Set([...access.rights, 'archiv.bearbeiten' as const]) } } });
		const listed = async (answer: Promise<unknown>) => ((await answer) as { result: { tools: { name: string }[] } }).result.tools.map((each) => each.name);
		expect(await listed(call('tools/list'))).toContain('save_trips');
		expect(await listed(call('tools/list'))).not.toContain('save_concerts');
		expect(await listed(as('tools/list'))).toEqual(expect.arrayContaining(['history', 'save_concerts', 'save_trips']));
		for (const [concerts, message] of [[[], '1 to 20'], [[{ ort: 'PZ' }], '"ort"'], [[{ title: 5 }], '"title"'], [[{ id: 'a', programme: [{ stück: 'Air' }] }], 'concerts.programme']] as const) {
			expect(await as('tools/call', { name: 'save_concerts', arguments: { concerts } })).toMatchObject({ result: { isError: true, content: [{ text: expect.stringContaining(message) }] } });
		}
	});

	it('gives the sheets of page tops as pictures, each after its file’s data, and takes proposals', async () => {
		const as = (name: string, args: object) =>
			handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { ...context(), locals: { auth: 'on', access: { ...access, rights: new Set(['archiv.bearbeiten' as const]) } } });
		const { result } = (await as('split_sheets', {})) as { result: { content: { text?: string }[] } };
		expect(result).not.toHaveProperty('structuredContent');
		expect(JSON.parse(result.content[0].text!)).toEqual({ files: 1, left: 3, url: 'https://noten.example/stuecke/aufteilen' });
		expect(result.content.slice(1)).toEqual([{ type: 'text', text: '{"file":"f1","pages":2}' }, { type: 'image', data: 'AQID', mimeType: 'image/webp' }]);
		expect(await as('propose_splits', { files: [{ file: 'f1', parts: [{ part: 'Pauke', pages: '1' }], leaveOut: '2' }] })).toMatchObject({ result: { structuredContent: { proposed: 1 } } });
		expect(await as('propose_splits', { files: [{ file: 'f1', parts: [{ part: 'Pauke' }] }] })).toMatchObject({ result: { isError: true, content: [{ text: expect.stringContaining('"pages"') }] } });
		expect(await call('tools/call', { name: 'split_sheets', arguments: {} })).toMatchObject({ error: { code: -32602 } });
	});

	it('replaces a file of a piece in two steps, as a new version of that very file', async () => {
		const as = (args: object, rights: Access['rights'] = new Set(['archiv.bearbeiten' as const])) =>
			handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'replace_file', arguments: args } }, { ...context(), locals: { auth: 'on', access: { ...access, rights } } });
		const url = 'https://noten.example/stuecke/p1/noten';
		expect(await as({ piece: 'p1', file: 'tuba', size: 1000 })).toMatchObject({ result: { structuredContent: { file: 'Egmont - Tuba.pdf', uploadTo: 'https://upload.example/1', url } } });
		expect(beginUpload).toHaveBeenCalledWith(expect.anything(), 'p1', { name: '', size: 1000, revise: 'tuba' }, 'https://noten.example');
		expect(await as({ piece: 'p1', file: 'tuba', uploaded: true })).toMatchObject({ result: { structuredContent: { file: 'Egmont - Tuba.pdf', oldVersionKept: true, url } } });
		for (const [args, message] of [[{ file: 'tuba' }, '"size"'], [{ file: 'x', size: 5 }, 'Diese Datei gibt es nicht'], [{ file: 'x', uploaded: true }, 'no such file']] as const) {
			expect(await as({ piece: 'p1', ...args })).toMatchObject({ result: { isError: true, content: [{ text: expect.stringContaining(message) }] } });
		}
		expect(await as({ piece: 'p1', file: 'tuba', size: 5 }, access.rights)).toMatchObject({ error: { code: -32602 } });
	});

	it('runs a tool as the member, and says what’s wrong with the arguments', async () => {
		expect(await call('tools/call', { name: 'whoami', arguments: {} })).toMatchObject({
			result: { structuredContent: { name: 'Anna', instruments: 'Bratsche', orchestras: ['A'], rights: ['ansehen', 'fahrten.bearbeiten'], connectionMay: ['read', 'write'] } }
		});
		expect(await call('tools/call', { name: 'log_practice', arguments: { minutes: 0 } })).toMatchObject({ result: { isError: true, content: [{ text: expect.stringContaining('minutes') }] } });
		expect(await call('tools/call', { name: 'nope', arguments: {} })).toMatchObject({ error: { code: -32602 } });
		expect(await call('tools/call', { name: 'whoami', arguments: [] })).toMatchObject({ error: { code: -32602 } });
	});

	it('turns a write on a read-only connection into a scope error, for the endpoint’s 403', async () => {
		await expect(call('tools/call', { name: 'answer_date', arguments: { id: 'x', answer: 'yes' } }, ['read'])).rejects.toBeInstanceOf(ScopeError);
	});

	it('lists the areas the member may open, by their rights and the parts of the app that are on', async () => {
		const pages = ((await tool('list_pages', {})).structuredContent as { pages: { path: string }[] }).pages.map((page) => page.path);
		expect(pages).toContain('/fahrten/{id}/kosten');
		// No right for lending instruments, and the album is off.
		expect(pages).not.toContain('/leihinstrumente');
		expect(pages).not.toContain('/fotos');
		expect(pages).not.toContain('/admin');
	});

	it('reads a page as the member: its own data as JSON, without the app’s frame, and its forms', async () => {
		// Forms only when asked for: they cost a second render of the page.
		expect((await tool('read_page', { path: '/fahrten/t1' })).structuredContent).not.toHaveProperty('forms');
		const page = await tool('read_page', { path: '/fahrten/t1', forms: true });
		expect(page.structuredContent).toEqual({
			path: '/fahrten/t1',
			url: 'https://noten.example/fahrten/t1',
			data: { trip: { title: 'Probenfahrt', from: '2027-03-01T00:00:00.000Z', going: ['Anna'] } },
			forms: [{ action: 'signUp', method: 'post', heading: 'Anmeldung', fields: [{ name: 'trip', type: 'hidden', value: 't1' }], buttons: [{ label: 'Anmelden' }] }]
		});
		expect(await tool('read_page', { path: '/admin' })).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('may not open') }] });
		expect(await tool('read_page', { path: 'https://evil.example/x' })).toMatchObject({ isError: true });
		expect(await tool('read_page', { path: '/kalender' })).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('try again in a minute') }] });
		// Signing in, passwords and app connections stay in the browser.
		expect(await tool('read_page', { path: '/oauth/authorize' })).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('can’t open') }] });
	});

	it('sends a form as the page does, and gives its answer or its refusal', async () => {
		expect((await tool('submit_form', { path: '/fahrten/t1', action: 'signUp', fields: { trip: 't1' } })).structuredContent).toEqual({ ok: true, status: 200, data: { saved: 'Angemeldet' } });
		const last = sent.at(-1)!;
		expect(last.headers.get('x-sveltekit-action')).toBe('true');
		expect(new URL(last.url).search).toBe('?/signUp');
		expect((await tool('submit_form', { path: '/fahrten/t1', action: 'remove' })).structuredContent).toEqual({ ok: true, status: 303, redirect: '/fahrten' });
		expect(await tool('submit_form', { path: '/fahrten/t1', action: 'signUp', fields: {} })).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('Bitte die Fahrt angeben.') }] });
		expect(await tool('submit_form', { path: '/profil', action: 'password', fields: {} })).toMatchObject({ isError: true });
		await expect(call('tools/call', { name: 'submit_form', arguments: { path: '/fahrten/t1' } }, ['read'])).rejects.toBeInstanceOf(ScopeError);
	});
});
