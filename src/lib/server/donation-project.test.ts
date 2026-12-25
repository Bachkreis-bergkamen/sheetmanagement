import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formData, type FormFields } from '#lib/testing/form.ts';
import { memoryStore } from './db/memory.ts';

let store = memoryStore();
let day = '2027-01-10';
let photos: object[] = [];
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./members.ts', () => ({ today: () => day }));
vi.mock('./website-photos.ts', () => ({ publicPhotos: async () => photos }));

const { euros, publicProject, saveProject } = await import('./donation-project.ts');

const project = { shown: 'on', titleDe: 'Ein Kontrabass', titleEn: 'A double bass', textDe: 'Für den Nachwuchs.', textEn: 'For beginners.', goal: '4.500 €', raised: '1200', photo: 'p1' };
const save = (fields: FormFields) => saveProject(formData({ ...project, ...fields }));

beforeEach(() => {
	store = memoryStore();
	day = '2027-01-10';
	photos = [{ id: 'p1', width: 1200, height: 800, credit: 'Mia', email: 'mia@example.org' }];
});

describe('the donation project', () => {
	it('is on the website only while it is ticked, with nothing about who uploaded the photo', async () => {
		expect(await publicProject()).toBeNull();
		expect(await save({})).toEqual({ projectSaved: true });
		expect(await publicProject()).toEqual({
			title: { de: 'Ein Kontrabass', en: 'A double bass' },
			text: { de: 'Für den Nachwuchs.', en: 'For beginners.' },
			goal: 4500,
			raised: 1200,
			asOf: '2027-01-10',
			photo: { id: 'p1', width: 1200, height: 800, credit: 'Mia' }
		});
		photos = [];
		expect(await publicProject()).not.toHaveProperty('photo');
		await saveProject(formData({ ...project, shown: undefined as never }));
		expect(await publicProject()).toBeNull();
	});

	it('says since when the amount is so', async () => {
		await save({});
		day = '2027-02-01';
		await save({ textDe: 'Neuer Text.' });
		expect((await publicProject())?.asOf).toBe('2027-01-10');
		await save({ raised: '1300' });
		expect((await publicProject())?.asOf).toBe('2027-02-01');
	});

	it('needs both languages and whole amounts', async () => {
		expect(await save({ textEn: '' })).toMatchObject({ status: 400 });
		expect(await save({ goal: '0' })).toMatchObject({ status: 400 });
		expect(await save({ raised: 'viel' })).toMatchObject({ status: 400 });
		expect(await publicProject()).toBeNull();
	});

	it('reads amounts as people write them', () => {
		expect(['1500', '1.500', '1 500 €', '12,50', '', '-5'].map(euros)).toEqual([1500, 1500, 1500, null, null, null]);
	});
});
