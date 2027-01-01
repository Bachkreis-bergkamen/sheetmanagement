import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryAlbumStore } from './album-store.ts';

const state = new Map<string, string>();
const album = new MemoryAlbumStore();
vi.mock('./album.ts', () => ({ albumStore: async () => album }));
vi.mock('./db/index.ts', () => ({ getStore: () => ({ getState: async (key: string) => state.get(key), setState: async (key: string, value: string) => void state.set(key, value) }) }));

const auth = { mode: 'on', sessionSecret: 'a secret for tests that is long enough' };
vi.mock('./auth/index.ts', () => ({ authConfig: () => auth }));

const { concertOnWebsite, editorPages, openWebsite, programmeUrl, readOutline, readChanges, resetText, saveOutline, saveText, saveTexts, undoText, websiteTexts, websiteUrl } = await import('./website-texts.ts');
const { clearPlace, placePhoto } = await import('./website-photos.ts');
const { PUT, POST } = await import('../../routes/api/website-texte/+server.ts');
const { editorPass, isEditorPass } = await import('./website-pass.ts');

const outline = (de = 'Viele fangen klein an.', revision = 'r1') => ({
	revision,
	pages: [{ id: 'orchester', title: 'Orchester', texts: [{ key: 'orchester.lead', de, en: 'Many start small.' }, { key: 'orchester.join', de: 'Mitspielen', en: 'Join us' }] }]
});
const lead = async () => (await editorPages())![0].texts[0];
const put = (body: string, headers: Record<string, string> = {}) =>
	PUT({ request: new Request('https://noten/api/website-texte', { method: 'PUT', body, headers }) } as Parameters<typeof PUT>[0]);

beforeEach(async () => {
	state.clear();
	await saveOutline(outline());
});

describe('the way to the website (#631)', () => {
	const site = { url: 'https://orchester.example' };

	it('stays hidden until the website says that everyone may open it', async () => {
		await saveOutline({ ...outline(), ...site });
		expect(await openWebsite()).toBeNull();
		expect(await concertOnWebsite('herbstkonzert-2026')).toBeNull();
	});

	it('doesn’t wait for a read begun by another request, which never settles once that one ended', async () => {
		await saveOutline({ ...outline(), ...site, concerts: '/konzerte/' });
		const get = vi.spyOn(state, 'get').mockReturnValueOnce(new Promise(() => {}) as never);
		void openWebsite();
		expect(await openWebsite()).toEqual({ ...site, concerts: '/konzerte/' });
		// The answer itself is remembered.
		await openWebsite();
		expect(get).toHaveBeenCalledTimes(2);
		get.mockRestore();
	});

	it('leads to the website and to a concert’s page there', async () => {
		await saveOutline({ ...outline(), ...site, concerts: '/konzerte/' });
		expect(await openWebsite()).toEqual({ ...site, concerts: '/konzerte/' });
		expect(await concertOnWebsite('herbstkonzert-2026')).toBe('https://orchester.example/konzerte/herbstkonzert-2026');
		expect(await concertOnWebsite(undefined)).toBeNull();
		// A preview again, e.g. to repair something.
		await saveOutline({ ...outline(), ...site });
		expect(await openWebsite()).toBeNull();
	});

	it('takes only a path of the website for its concerts', () => {
		for (const [concerts, kept] of [['/konzerte/', '/konzerte/'], ['//elsewhere.example/', undefined], ['https://elsewhere.example/', undefined], [5, undefined]]) {
			expect(readOutline({ ...outline(), ...site, concerts })?.concerts).toBe(kept);
		}
	});
});

describe('the website’s texts', () => {
	it('has no pages for the editor until the website sent them', async () => {
		state.clear();
		expect(await editorPages()).toBeNull();
		expect(await websiteTexts()).toEqual({ version: 1, outline: null, texts: {}, photos: {} });
	});

	it('knows a concert’s programme there only once the website says where it is', async () => {
		expect(await programmeUrl('gala-2027')).toBeNull();
		await saveOutline(readOutline({ ...outline(), programme: 'https://example.org/konzerte/{slug}/programm' })!);
		expect(await programmeUrl('gala-2027')).toBe('https://example.org/konzerte/gala-2027/programm');
		expect(readOutline({ ...outline(), programme: 'http://example.org/{slug}' })).not.toHaveProperty('programme');
	});

	it('gives the website only what an editor changed, in the changed language', async () => {
		expect(await saveText('orchester.lead', ' Alle fangen\nklein an. ', 'Many start small.')).toBeNull();
		expect(await websiteTexts()).toEqual({ version: 1, outline: 'r1', texts: { 'orchester.lead': { de: 'Alle fangen klein an.' } }, photos: {} });
	});

	it('asks to check the other language when only one was changed', async () => {
		await saveText('orchester.lead', 'Alle fangen klein an.', 'Many start small.');
		expect((await lead()).check).toBe('en');
		await saveText('orchester.lead', 'Alle fangen klein an.', 'Everyone starts small.');
		expect((await lead()).check).toBe('de');
		await saveText('orchester.lead', 'Neu.', 'New.');
		expect((await lead()).check).toBeUndefined();
	});

	it('goes back to the version before the last save, and forward again', async () => {
		await saveText('orchester.lead', 'Eins.', 'One.');
		await saveText('orchester.lead', 'Zwei.', 'Two.');
		await undoText('orchester.lead');
		expect((await lead()).now).toEqual({ de: 'Eins.', en: 'One.' });
		await undoText('orchester.lead');
		expect((await lead()).now).toEqual({ de: 'Zwei.', en: 'Two.' });
	});

	it('goes back to the website’s own words, which then follow the website', async () => {
		await saveText('orchester.lead', 'Eins.', 'One.');
		await resetText('orchester.lead');
		expect((await websiteTexts()).texts).toEqual({});
		await saveOutline(outline('Neu gebaut.', 'r2'));
		expect(await lead()).toMatchObject({ now: { de: 'Neu gebaut.', en: 'Many start small.' }, changed: false });
	});

	it('keeps both changes when two editors save at once', async () => {
		await Promise.all([saveText('orchester.lead', 'Eins.', 'One.'), saveText('orchester.join', 'Komm dazu', 'Come along')]);
		expect(Object.keys((await websiteTexts()).texts).sort()).toEqual(['orchester.join', 'orchester.lead']);
	});

	it.each([
		['orchester.lead', '', 'x', 'empty'],
		['orchester.lead', 'x', ' \n ', 'empty'],
		['orchester.lead', 'x'.repeat(3001), 'x', 'tooLong'],
		['orchester.weg', 'x', 'x', 'gone']
	])('refuses to save %s as "%.5s" / "%.5s": %4$s', async (key, de, en, problem) => {
		expect(await saveText(key, de, en)).toBe(problem);
		expect((await websiteTexts()).texts).toEqual({});
	});
});

describe('photos on the website', () => {
	const words = { de: 'Schluss\napplaus', en: 'Final applause' };
	const add = async (credit?: string, isPublic = true) => {
		const { id } = await album.addPhoto({ album: 'termin:k1', kind: 'konzert', title: 'Konzert', day: '2026-12-01', email: 'mia@x.org', name: 'Mia', width: 3, height: 2, type: 'image/jpeg', bytes: 1, ...(credit ? { credit } : {}) });
		await album.approve(id, isPublic, 'vera@x.org');
		return id;
	};

	it('puts an approved photo in its place, until it is taken away or off the website', async () => {
		const id = await add('Jan Foto');
		expect(await placePhoto('start.band', id, words, 'top')).toBeNull();
		expect((await websiteTexts()).photos).toEqual({ 'start.band': { id, credit: 'Jan Foto', width: 3, height: 2, de: 'Schluss applaus', en: 'Final applause', focus: 'top' } });
		await album.approve(id, false, 'vera@x.org');
		expect((await websiteTexts()).photos).toEqual({});
		await album.approve(id, true, 'vera@x.org');
		await clearPlace('start.band');
		expect((await websiteTexts()).photos).toEqual({});
	});

	it('refuses one that is not for the website, has no photographer, or no description', async () => {
		expect(await placePhoto('start.band', await add('Jan Foto', false), words, 'center')).toBe('photoGone');
		expect(await placePhoto('start.band', await add(), words, 'center')).toBe('photoGone');
		expect(await placePhoto('start.band', await add('Jan Foto'), { de: 'Applaus', en: ' ' }, 'center')).toBe('description');
	});
});

describe('the outline the website sends', () => {
	it('names places for photos, each once', () => {
		const [page] = outline().pages;
		const places = [{ key: 'start.band', label: 'Das ganze Orchester' }];
		expect(readOutline({ revision: 'r', pages: [{ ...page, photos: places }] })?.pages[0].photos).toEqual(places);
		expect(readOutline({ revision: 'r', pages: [{ ...page, photos: [...places, ...places] }] })).toBeNull();
	});

	it('refuses what is no outline, and a key used twice', () => {
		const [page] = outline().pages;
		for (const bad of [null, [], { revision: 'r' }, { revision: '', pages: [page] }, { revision: 'r', pages: [page, page] }, { revision: 'r', pages: [{ ...page, texts: [{ key: 'a', de: 1, en: '' }] }] }]) expect(readOutline(bad)).toBeNull();
	});

	it('is taken from the website’s Worker, never from the internet', async () => {
		const body = JSON.stringify(outline('Fremd.', 'r9'));
		expect((await put(body, { 'cf-connecting-ip': '203.0.113.7' })).status).toBe(403);
		expect((await websiteTexts()).outline).toBe('r1');
		expect((await put('kein JSON')).status).toBe(400);
		expect((await put(body)).status).toBe(204);
		expect((await websiteTexts()).outline).toBe('r9');
	});
});

describe('the live editor', () => {
	it('knows the website’s address only when it is one to open', async () => {
		expect(await websiteUrl()).toBeNull();
		for (const [url, kept] of [
			['https://example.org', 'https://example.org'],
			['http://localhost:5180', 'http://localhost:5180'],
			['http://example.org', undefined],
			['javascript:alert(1)', undefined],
			[7, undefined]
		])
			expect(readOutline({ ...outline(), url })?.url).toBe(kept);
	});

	it('saves several texts at once, or none of them', async () => {
		const join = { key: 'orchester.join', de: 'Mach mit', en: 'Join in' };
		expect(await saveTexts([join, { key: 'orchester.lead', de: ' ', en: 'x' }])).toEqual({ key: 'orchester.lead', problem: 'empty' });
		expect(await saveTexts([join, { key: 'gone', de: 'x', en: 'x' }])).toEqual({ key: 'gone', problem: 'gone' });
		expect((await websiteTexts()).texts).toEqual({});
		expect(await saveTexts([join, { key: 'orchester.lead', de: 'Neu', en: 'New' }])).toBeNull();
		expect((await websiteTexts()).texts).toEqual({ 'orchester.join': { de: 'Mach mit', en: 'Join in' }, 'orchester.lead': { de: 'Neu', en: 'New' } });
	});

	it('reads only a list of changes', () => {
		const change = { key: 'a', de: 'b', en: 'c' };
		expect(readChanges(JSON.stringify([change]))).toEqual([change]);
		for (const wrong of [null, 'no json', '[]', '{}', '[{"key":"a","de":"b"}]']) expect(readChanges(wrong)).toBeNull();
	});

	it('has a pass the website can check, for a few minutes, and only from Worker to Worker', async () => {
		const pass = await editorPass();
		const ask = async (body: unknown, headers: Record<string, string> = {}) =>
			(await POST({ request: new Request('https://noten/api/website-texte', { method: 'POST', body: JSON.stringify(body), headers }) } as Parameters<typeof POST>[0])).status;
		expect(await ask({ pass })).toBe(204);
		expect(await ask({ pass }, { 'cf-connecting-ip': '192.0.2.1' })).toBe(403);
		for (const wrong of [{ pass: `${pass}x` }, { pass: 7 }, {}, null]) expect(await ask(wrong)).toBe(403);
		expect(await isEditorPass(pass, Date.now() + 11 * 60_000)).toBe(false);
	});
});
