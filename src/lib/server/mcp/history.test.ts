import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYOUT, buildRepertoire, type SheetValues } from '#lib/repertoire/sheet.ts';
import { linkSources } from '#lib/repertoire/link.ts';
import type { Right } from '#lib/access/access.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';
import { MemoryTripStore } from '../trips-store.ts';

/** An assistant completing the orchestra's past: what it is shown, what is saved and what is refused. */

const sheet = fakeSheet();
let trips = new MemoryTripStore();
const grid = (key: 'pieces' | 'concerts' | 'program') => {
	const columns = LAYOUT[key].columns as Record<string, string>;
	return [Object.values(columns), ...sheet.tabs[key]!.map((row) => Object.keys(columns).map((column) => row[column] ?? ''))];
};
/** The real library, built from the tabs above. */
vi.mock('../sheet-writes.ts', () => sheet.module);
vi.mock('../catalog.ts', () => ({ getCatalog: async () => ({ ok: false, reason: 'not-configured' }) }));
vi.mock('../schedule.ts', () => ({ getSchedule: async () => ({ ok: false, reason: 'not-configured' }) }));
vi.mock('../repertoire.ts', async (original) => ({
	...(await original<object>()),
	getRepertoire: async () => {
		const repertoire = buildRepertoire({ pieces: grid('pieces'), concerts: grid('concerts'), program: grid('program') } as SheetValues);
		return { ok: true, repertoire, links: linkSources(repertoire, [], [], 'Europe/Berlin'), storedAt: 0 };
	},
	getMusicConfig: async () => (await import('#lib/config/index.ts')).config,
	getAccessList: async () => null
}));
vi.mock('../trips.ts', () => ({
	tripStore: () => trips,
	tripViewer: async () => ({ email: 'leo@example.org' }),
	visibleTrips: async () => (await trips.list()).map((trip) => ({ trip, participants: [] }))
}));
vi.mock('../env.ts', async (original) => ({ ...(await original<object>()), isOn: () => true }));

const { config } = await import('#lib/config/index.ts');
const [first] = config.orchestras;
const { listHistory, saveConcerts, saveTrips } = await import('./history.ts');
const locals = (rights: Right[] = ['archiv.bearbeiten', 'programme.bearbeiten', 'fahrten.bearbeiten', 'termine.planen']) =>
	({ auth: 'on', access: { user: { email: 'leo@example.org', name: 'Leo' }, member: true, bootstrapAdmin: false, rights: new Set(rights) } }) as unknown as App.Locals;
const save = (...concerts: Parameters<typeof saveConcerts>[1]) => saveConcerts(locals(), concerts);
const concert = (title: string, date: string, more: Record<string, string> = {}) => ({ title, date, ...more });

beforeEach(() => {
	trips = new MemoryTripStore();
	sheet.tabs.pieces = [{ title: 'Egmont-Ouvertüre', composer: 'Ludwig van Beethoven' }, { title: 'Air', composer: 'Bach' }];
	sheet.tabs.concerts = [concert('Herbstkonzert', '2008-09-14'), concert('Jubiläum', '2019', { location: 'Konzertaula Kamen' })];
	sheet.tabs.program = [{ concert: 'Herbstkonzert', position: '1', piece: 'Air' }];
});

describe('the list', () => {
	it('has every concert and trip in short, leaving out what is missing', async () => {
		await trips.create({ title: 'Peru 2015', kind: 'konzertfahrt', firstDay: '2015-06-01', lastDay: '2015-06-25', orchestras: [], organisers: [], stops: [{ place: 'Lima', from: '2015-06-01', until: '2015-06-25' }], lists: [], questions: [] }, 'x');
		const list = await listHistory(locals());
		expect(list.concerts).toEqual([
			{ id: 's-jubilaum', date: '2019', title: 'Jubiläum', place: 'Konzertaula Kamen' },
			{ id: 's-herbstkonzert', date: '2008-09-14', title: 'Herbstkonzert', pieces: 1 }
		]);
		expect(list.trips).toEqual([{ id: expect.any(String), title: 'Peru 2015', kind: 'konzertfahrt', from: '2015-06-01', to: '2015-06-25', places: ['Lima'] }]);
	});
});

describe('concerts', () => {
	it('are added with their programme; a shared name keeps the older programme where it was', async () => {
		const result = await save({ title: 'Herbstkonzert', date: '10.10.2010', place: 'PZ', orchestra: first, programme: [{ piece: 'egmont-ouvertüre' }, { piece: 'Born This Way', composer: 'Lady Gaga', notes: 'Finale' }] });
		expect(result).toEqual({ added: [{ id: 's-herbstkonzert-2010-10-10', title: 'Herbstkonzert', date: '2010-10-10' }], filled: 0, programmePieces: 2, newPieces: ['Born This Way'] });
		expect(sheet.tabs.concerts![2]).toMatchObject({ title: 'Herbstkonzert', date: '2010-10-10', location: 'PZ', orchestra: first });
		expect(sheet.tabs.program!.map((row) => `${row.concert} ${row.position} ${row.piece}`)).toEqual([
			'Herbstkonzert (14.09.2008) 1 Air',
			'Herbstkonzert (10.10.2010) 1 Egmont-Ouvertüre',
			'Herbstkonzert (10.10.2010) 2 Born This Way'
		]);
		expect(sheet.tabs.pieces![2]).toMatchObject({ title: 'Born This Way', composer: 'Lady Gaga' });
	});

	it('aren’t added twice: neither one the archive may have, nor two in one call', async () => {
		const result = await save({ title: 'Festkonzert', date: '2019-05-04' }, { title: 'Gala', date: '2011-10-02' }, { title: '9. Galakonzert', date: '2011-10-02' });
		expect(result.added.map(({ title }) => title)).toEqual(['Gala']);
		expect(result.skipped).toMatchObject([{ entry: 'Festkonzert, 2019-05-04', similar: ['s-jubilaum: Jubiläum, 2019'] }, { similar: ['Gala, 2011-10-02'] }]);
		expect((await save({ title: 'Festkonzert', date: '2019-05-04', separate: true })).added).toHaveLength(1);
	});

	it('get what is missing and a more exact date, while what is there stays', async () => {
		expect(await save({ id: 's-jubilaum', date: '2019-09-28', place: 'Stadthalle' }, { id: 's-herbstkonzert', place: 'Aula', programme: [{ piece: 'Air' }, { piece: 'Egmont-Ouvertüre' }] })).toEqual({
			added: [],
			filled: 1,
			changed: [{ entry: 's-jubilaum', field: 'date', before: '2019', after: '2019-09-28' }],
			programmePieces: 1,
			skipped: [{ entry: 's-jubilaum', field: 'place', reason: expect.stringContaining('correct: true') }]
		});
		expect(sheet.tabs.concerts).toMatchObject([{ location: 'Aula' }, { date: '2019-09-28', location: 'Konzertaula Kamen' }]);
		expect(sheet.tabs.program).toMatchObject([{ piece: 'Air', position: '1' }, { piece: 'Egmont-Ouvertüre', position: '2' }]);
	});

	it('are corrected only when told to, and say what was there', async () => {
		expect((await save({ id: 's-herbstkonzert', date: '2008-09-15' })).skipped).toHaveLength(1);
		expect(await save({ id: 's-herbstkonzert', title: 'Galakonzert', date: '2008-09-15', correct: true })).toEqual({
			added: [],
			filled: 0,
			changed: [
				{ entry: 's-herbstkonzert', field: 'title', before: 'Herbstkonzert', after: 'Galakonzert' },
				{ entry: 's-herbstkonzert', field: 'date', before: '2008-09-14', after: '2008-09-15' }
			]
		});
		// The programme names the concert by its text and follows.
		expect(sheet.tabs.program![0].concert).toBe('Galakonzert');
	});

	it('refuse what is ahead, unreadable or unknown, and give similar pieces to choose from', async () => {
		const before = structuredClone(sheet.tabs);
		const result = await save(
			{ title: 'Galakonzert', date: '2999-01-01' },
			{ title: 'Matinee', date: 'im Herbst' },
			{ id: 'nichts', place: 'PZ' },
			{ id: 's-herbstkonzert', orchestra: 'Philharmoniker', programme: [{ piece: 'Egmont Ouverture' }] }
		);
		expect(result.skipped!.map(({ field, reason }) => `${field ?? ''} ${reason}`)).toEqual([
			expect.stringContaining('ahead'),
			expect.stringContaining('date write it as'),
			expect.stringContaining('needs a title and a date'),
			expect.stringContaining('no such concert'),
			expect.stringContaining('orchestra one or more of'),
			expect.stringContaining('may be one of these')
		]);
		expect(result.skipped!.at(-1)!.similar).toEqual(['Egmont-Ouvertüre']);
		expect(sheet.tabs).toEqual(before);
	});

	it('need the right for their programme', async () => {
		const result = await saveConcerts(locals(['archiv.bearbeiten']), [{ id: 's-herbstkonzert', place: 'PZ', programme: [{ piece: 'Egmont-Ouvertüre' }] }]);
		expect(result).toMatchObject({ filled: 1, skipped: [{ field: 'programme' }] });
		expect(sheet.tabs.program).toHaveLength(1);
	});
});

describe('trips', () => {
	const peru = { title: 'Peru 2015', from: '2015-06-01', to: '2015-06-30', places: ['Lima, Peru'] };

	it('are added when they are over and none is there on these days', async () => {
		const result = await saveTrips(locals(), [peru, { title: 'Lima', from: '2015-06-10', to: '2015-06-17' }, { title: 'Sevilla', from: '2999-02-06', to: '2999-02-13' }, { title: 'Emden', from: '2020-13' }]);
		expect(result).toMatchObject({ added: [{ title: 'Peru 2015' }], skipped: [{ entry: 'Lima', similar: [expect.stringContaining('Peru 2015')] }, { reason: expect.stringContaining('ahead') }, { entry: 'Emden', reason: expect.any(String) }] });
		expect(await trips.list()).toMatchObject([{ title: 'Peru 2015', kind: 'konzertfahrt', lists: [], createdBy: 'leo@example.org', stops: [{ place: 'Lima, Peru' }] }]);
	});

	it('may have only a year or month, made more exact later without asking', async () => {
		expect(await saveTrips(locals(), [{ title: 'China', from: '2001', places: ['Peking'] }, { title: 'Emden', from: '1997-10' }])).toMatchObject({ added: [{ title: 'China' }, { title: 'Emden' }] });
		const list = (await listHistory(locals())).trips;
		expect(list).toMatchObject([{ from: '2001', to: '2001' }, { from: '1997-10', to: '1997-10' }]);
		expect(await saveTrips(locals(), [{ title: 'Shanghai', from: '2001-05-02', to: '2001-05-09' }])).toMatchObject({ skipped: [{ similar: [expect.stringMatching(/China, 2001$/)] }] });
		const { id } = list[0];
		expect(await saveTrips(locals(), [{ id, from: '2004' }])).toMatchObject({ skipped: [{ field: 'days' }] });
		expect(await saveTrips(locals(), [{ id, from: '2001-10' }])).toMatchObject({ changed: [{ before: '2001', after: '2001-10' }] });
		expect(await saveTrips(locals(), [{ id, from: '2001-10-03', to: '2001-10-12' }])).toMatchObject({ changed: [{ before: '2001-10', after: '2001-10-03 – 2001-10-12' }] });
		const trip = (await trips.get(id))!;
		expect(trip).toMatchObject({ firstDay: '2001-10-03', lastDay: '2001-10-12', stops: [{ place: 'Peking', from: '2001-10-03', until: '2001-10-12' }] });
		expect(trip.known).toBeUndefined();
	});

	it('get what is missing; other days and places only when told to', async () => {
		await saveTrips(locals(), [peru]);
		const [{ id }] = await trips.list();
		await trips.update(id, { ...(await trips.get(id))!, organisers: ['eva@example.org'] });
		expect(await saveTrips(locals(), [{ id, note: 'Zu Gast am Colegio Humboldt.', from: '2015-06-10', to: '2015-06-17' }])).toEqual({ added: [], filled: 1, skipped: [{ entry: id, field: 'days', reason: expect.stringContaining('correct: true') }] });
		const result = await saveTrips(locals(), [{ id, from: '2015-06-10', to: '2015-06-17', places: ['Lima, Peru', 'Ica'], correct: true }]);
		expect(result).toMatchObject({ filled: 0, changed: [{ field: 'days', before: '2015-06-01 – 2015-06-30' }, { field: 'places', before: 'Lima, Peru' }] });
		expect(await trips.get(id)).toMatchObject({
			firstDay: '2015-06-10',
			note: 'Zu Gast am Colegio Humboldt.',
			organisers: ['eva@example.org'],
			stops: [
				{ place: 'Lima, Peru', from: '2015-06-10', until: '2015-06-17' },
				{ place: 'Ica', from: '2015-06-10', until: '2015-06-17' }
			]
		});
	});
});
