import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { MemoryPhotoFiles } from './album-store.ts';
import { memoryStore } from './db/memory.ts';
import { MemoryStoryStore } from './stories-store.ts';

/** Memories from the website (bachkreis-seite #55): nothing appears unseen, no picture without consent. */

const state = vi.hoisted(() => {
	Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env: { DB: {} } } });
	return { stories: null as unknown, store: null as unknown, files: null as unknown, stored: 0 };
});
vi.mock('./env.ts', () => ({ isDemo: () => false, features: () => ({ album: true }), orchestra: () => ({ name: 'Musterorchester' }) }));
vi.mock('./feature-store.ts', () => ({ demoState: () => () => null, featureStore: () => () => state.stories }));
vi.mock('./db/index.ts', () => ({ getStore: () => state.store }));
vi.mock('./members.ts', () => ({ today: () => '2027-03-10' }));
vi.mock('./album.ts', () => ({ ALBUM_RIGHT: 'fotos.freigeben', albumStore: async () => ({}), photoFiles: () => state.files, storageUse: async () => ({ stored: state.stored, budget: 1000 }) }));

const { approveStory, publicStories, removeStory, sendStory, storiesPage } = await import('./stories.ts');
const { GET } = await import('../../routes/api/geschichten/[id]/[size]/+server.ts');

const JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, ...new Array(20).fill(0)));
const photo = { full: JPEG, thumb: JPEG, width: 1600, height: 1000 };
const story = { year: 1987, text: 'Der Bus blieb mitten in der Nacht stehen.', name: ' Uwe ' };
const post = (fields: FormFields) => new Request('http://app/fotos/geschichten', { method: 'POST', body: formData(fields) });
const only = async () => (await storiesPage()).waiting[0];
const picture = async (id: string, rights: string[] = []) =>
	(GET as unknown as (event: object) => Promise<Response>)({ params: { id, size: 'klein' }, locals: { access: { rights: new Set(rights) } } }).then(
		(response) => response.status,
		(cause: { status: number }) => cause.status
	);

beforeEach(() => Object.assign(state, { stories: new MemoryStoryStore(), store: memoryStore(), files: new MemoryPhotoFiles(), stored: 0 }));

describe('memories from the website', () => {
	it('appear only once approved, with what was corrected', async () => {
		expect(await sendStory(story, '1')).toEqual({ ok: true });
		expect(await publicStories()).toEqual([]);
		const { id, name } = await only();
		expect(name).toBe('Uwe');
		expect(await approveStory(post({ id, year: '1986', text: story.text, name: '' }))).toEqual({ saved: true });
		expect(await publicStories()).toMatchObject([{ year: 1986, name: '' }]);
	});

	it('need a year the orchestra knows and a few words', async () => {
		expect(await sendStory({ ...story, year: 1901 }, '1')).toMatchObject({ problem: 'year' });
		expect(await sendStory({ ...story, year: 2028 }, '1')).toMatchObject({ problem: 'year' });
		expect(await sendStory({ ...story, text: 'Schön!' }, '1')).toMatchObject({ problem: 'text' });
		await sendStory(story, '1');
		expect(await approveStory(post({ id: (await only()).id, year: '1987', text: '' }))).toMatchObject({ status: 400 });
		expect(await publicStories()).toEqual([]);
	});

	it('take a picture only with consent, and show it to nobody else before it is approved', async () => {
		expect(await sendStory({ ...story, photo }, '1')).toMatchObject({ problem: 'consent' });
		expect(await sendStory({ ...story, photo: { ...photo, full: btoa('<svg>') }, consent: true }, '1')).toMatchObject({ problem: 'photo' });
		expect(await sendStory({ ...story, photo, consent: true }, '1')).toEqual({ ok: true });
		const { id } = await only();
		expect(await picture(id)).toBe(404);
		expect(await picture(id, ['fotos.freigeben'])).toBe(200);
		await approveStory(post({ id, year: '1987', text: story.text }));
		expect(await picture(id)).toBe(200);
		await approveStory(post({ id, year: '1987', text: story.text, dropPhoto: 'on' }));
		expect(await picture(id)).toBe(404);
		expect(await (state.files as MemoryPhotoFiles).get(id, 'full')).toBeNull();
	});

	it('are deleted with their picture', async () => {
		await sendStory({ ...story, photo, consent: true }, '1');
		const { id } = await only();
		expect(await removeStory(post({ id }))).toEqual({ removed: true });
		expect(await (state.files as MemoryPhotoFiles).get(id, 'thumb')).toBeNull();
		expect(await removeStory(post({ id }))).toMatchObject({ status: 404 });
	});

	it('come at most five an hour from one visitor, and without pictures once the storage is full', async () => {
		state.stored = 990;
		expect(await sendStory({ ...story, photo, consent: true }, '1')).toMatchObject({ problem: 'unavailable' });
		for (let i = 0; i < 4; i++) expect(await sendStory(story, '1')).toEqual({ ok: true });
		expect(await sendStory(story, '1')).toMatchObject({ status: 429, problem: 'rate' });
	});
});
