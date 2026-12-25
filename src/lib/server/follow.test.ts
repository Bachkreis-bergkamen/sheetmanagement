import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Who may keep the lines tapped along to a recording, and for what. */

const part = (id: string, mimeType: string, kind: string) => ({ id, label: id, mimeType, kind, status: 'ok' });
const piece = { id: 'aida', parts: [part('viola', 'application/pdf', 'part'), part('track', 'audio/mpeg', 'audio')] };
const hits = { count: 0 };

vi.mock('cloudflare:workers', () => ({ env: {} }));
vi.mock('./env.ts', () => ({ isDemo: () => true }));
vi.mock('./catalog.ts', () => ({ getCatalog: async () => ({ ok: true, catalog: { pieces: [piece] } }) }));
vi.mock('./library.ts', () => ({ getLibrary: async () => ({ piecesById: new Map([['aida', { sheet: { recordings: [{ url: 'https://youtu.be/abc', youtube: 'abc', start: 90 }, { url: 'https://example.org' }] } }]]) }) }));
vi.mock('./practice.ts', () => ({ archivePart: (_: unknown, id: string) => (id === 'viola' ? { piece, part: piece.parts[0] } : null) }));
vi.mock('./polls-store.ts', () => ({ perDatabase: () => () => null }));
vi.mock('./db/index.ts', () => ({ getStore: () => ({ hit: async () => ++hits.count }) }));

const { followsOf, resetDemoFollows, saveFollow } = await import('./follow.ts');

const mia = { auth: 'on', access: { user: { email: 'mia@example.org' }, member: true } } as unknown as App.Locals;
const guest = { auth: 'on', access: { user: { email: 'gast@example.org' }, member: false } } as unknown as App.Locals;
const follow = { cues: [{ at: 1, page: 1, x0: 0.1, x1: 0.9, y0: 0.2, y1: 0.3 }], end: 5 };
const body = { file: 'viola', recording: 'abc@90', follow };

beforeEach(() => {
	hits.count = 0;
	resetDemoFollows();
});

describe('saveFollow', () => {
	it('keeps a member’s lines for the part’s video and audio file', async () => {
		await saveFollow(mia, body);
		await saveFollow(mia, { ...body, recording: '/api/hoerbeispiel/track' });
		expect(await followsOf('viola')).toEqual({ 'abc@90': follow, '/api/hoerbeispiel/track': follow });
	});

	it.each([
		['someone who is no member', guest, body, 403],
		['a file the archive has not got', mia, { ...body, file: 'weg' }, 404],
		['a recording of another piece', mia, { ...body, recording: 'xyz' }, 404],
		['a recording that only opens elsewhere', mia, { ...body, recording: 'undefined' }, 404],
		['lines that make no sense', mia, { ...body, follow: { cues: [], end: 1 } }, 400],
		['no body', mia, null, 400]
	])('refuses %s', async (_, locals, sent, status) => {
		await expect(saveFollow(locals, sent)).rejects.toMatchObject({ status });
		expect(await followsOf('viola')).toEqual({});
	});

	it('slows down a flood', async () => {
		hits.count = 10;
		await expect(saveFollow(mia, body)).rejects.toMatchObject({ status: 429 });
	});
});
