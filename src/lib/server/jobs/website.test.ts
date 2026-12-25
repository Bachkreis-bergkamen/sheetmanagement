import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { kept: {} as Record<string, unknown>, pages: [] as string[], answer: async (_url: string): Promise<Response> => new Response('ok'), notices: [] as { title: string; body: string }[] };

vi.mock('../app-state.ts', async (original) => ({
	...(await original<typeof import('../app-state.ts')>()),
	readState: async (key: string, read: (value: unknown) => unknown) => read(state.kept[key]),
	writeState: async (key: string, value: unknown) => void (state.kept[key] = value)
}));
vi.mock('../website-texts.ts', () => ({ watchedPages: async () => state.pages }));
vi.mock('../maintainers.ts', () => ({ maintainers: () => ['dev@example.org'] }));
vi.mock('./deliver.ts', () => ({
	channels: async () => ({}),
	channelsSetUp: () => true,
	deliver: async (_to: string, notice: { title: string; body: string }) => (state.notices.push(notice), 'push')
}));
vi.stubGlobal('fetch', (url: string) => state.answer(url));

const { watchWebsite } = await import('./website.ts');
const status = (code: number) => async () => new Response('', { status: code });

describe('watching the website (#633)', () => {
	beforeEach(() => {
		Object.assign(state, { kept: {}, pages: ['https://seite.example.org/', 'https://seite.example.org/konzerte'], answer: status(200), notices: [] });
	});

	it('tells the maintainers after the second failure in a row, once, and when it is back', async () => {
		expect((await watchWebsite()).ok).toBe(true);
		state.answer = async (url) => new Response('', { status: url.endsWith('/konzerte') ? 503 : 200 });
		expect(await watchWebsite()).toMatchObject({ ok: false, summary: expect.stringContaining('/konzerte (503)') });
		expect(state.notices).toEqual([]);
		await watchWebsite();
		await watchWebsite();
		expect(state.notices).toMatchObject([{ title: 'Website nicht erreichbar', body: expect.stringContaining('/konzerte (503)') }]);
		state.answer = status(200);
		await watchWebsite();
		await watchWebsite();
		expect(state.notices).toMatchObject([{}, { title: 'Website wieder erreichbar' }]);
	});

	it('stays quiet about a single failure', async () => {
		for (const code of [200, 500, 200, 500, 200]) {
			state.answer = status(code);
			await watchWebsite();
		}
		expect(state.notices).toEqual([]);
	});

	it('takes no answer at all as a failure', async () => {
		await watchWebsite();
		state.answer = async () => {
			throw new TypeError('fetch failed');
		};
		await watchWebsite();
		expect(await watchWebsite()).toMatchObject({ ok: false });
		expect(state.notices).toHaveLength(1);
	});

	it('counts the preview’s password page as working', async () => {
		state.answer = status(401);
		expect((await watchWebsite()).ok).toBe(true);
	});

	it('sends nothing about an address that never answered, or without a website', async () => {
		state.answer = status(404);
		for (let i = 0; i < 3; i++) expect((await watchWebsite()).ok).toBe(false);
		state.pages = [];
		expect((await watchWebsite()).ok).toBe(true);
		expect(state.notices).toEqual([]);
	});
});
