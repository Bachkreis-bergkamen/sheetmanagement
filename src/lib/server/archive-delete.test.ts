import { beforeEach, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { Right } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import type { TabKey } from '#lib/repertoire/sheet.ts';
import { formData } from '#lib/testing/form.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryAlbumStore } from './album-store.ts';
import type { Store } from './db/index.ts';
import { memoryStore } from './db/memory.ts';
import { sqlStore } from './db/sql.ts';

/** Deleting a concert of the archive: only what is its own goes, nothing of its neighbours'. */

let store: Store;
let album: MemoryAlbumStore;
let events = new Map<string, unknown>();
let calendarRead = true;
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./sheet-lock.ts', () => ({ withSheetLock: <T>(run: () => Promise<T>) => run() }));
vi.mock('./catalog.ts', () => ({ getCatalog: async () => ({ ok: false, reason: 'not-configured' }) }));
vi.mock('./schedule.ts', () => ({
	getSchedule: async () => (calendarRead ? { ok: true, events: [...events.values()], byId: events, snapshot: events } : { ok: false, reason: 'failed' })
}));
vi.mock('./album.ts', () => ({ albumStore: async () => album }));

const { appendRecords, ensureTab, readTab, refreshAfterWrite } = await import('./sheet-writes.ts');
const { getLibrary } = await import('./library.ts');
const { concertVersion } = await import('./archive.ts');
const { findConcertRow } = await import('#lib/repertoire/sheet.ts');
const { publicDetails, publishedIds, setPublicDetails, setPublished } = await import('./public-concerts.ts');
const { reportScopeOf, setReportScope } = await import('./report-scope.ts');
const { deleteArchiveConcert, deletePreview } = await import('./archive-delete.ts');

const locals = (...rights: Right[]) => ({ auth: 'on', access: { user: { email: 'nora@example.org', name: 'Nora Notenwart' }, rights: new Set<Right>(rights) } }) as unknown as App.Locals;

const fill = async (tab: TabKey, rows: Record<string, string>[]) => {
	await ensureTab(tab);
	await appendRecords(tab, await readTab(tab), rows as never);
};
const concertOf = async (title: string, date?: string) =>
	(await getLibrary()).concerts.find((concert) => concert.sheet?.title === title && (!date || concert.dateKey === date))!;
const programOf = async (title: string) => (await concertOf(title)).program.map((item) => item.title);

/** Deletes it as its page does; "deleted", or the refusal's status. */
async function remove(id: string, { version, rights = ['archiv.bearbeiten'] as Right[] } = {} as { version?: string; rights?: Right[] }) {
	const sheet = (await getLibrary()).concertsById.get(id)?.sheet;
	const row = sheet && findConcertRow(await readTab('concerts'), sheet);
	try {
		const refused = await deleteArchiveConcert(locals(...rights), id, formData({ version: version ?? (row ? concertVersion(row) : '') }));
		return { status: refused.status, error: refused.data.deleteError };
	} catch (cause) {
		if (isRedirect(cause)) return 'deleted';
		if (isHttpError(cause)) return { status: cause.status };
		throw cause;
	}
}

const photo = (key: string) =>
	album.addPhoto({ album: key, kind: 'konzert', title: 'Konzert', day: '1957', email: 'mia@example.org', name: 'Mia Beispiel', width: 10, height: 10, type: 'image/jpeg', bytes: 10 });

describeStore('deleting an archive concert', { sql: sqlStore, memory: memoryStore }, (make) => {
	beforeEach(async () => {
		store = make();
		album = new MemoryAlbumStore();
		events = new Map();
		calendarRead = true;
		await fill('pieces', [{ title: 'Egmont' }, { title: 'Moldau' }]);
		await fill('concerts', [
			{ title: 'Weihnachtskonzert', date: '1957-12-21' },
			{ title: 'Weihnachtskonzert', date: '1958-12-20' },
			{ title: 'Sommerkonzert', date: '1975', partners: 'Kammerchor' }
		]);
		await fill('program', [
			{ concert: 'Weihnachtskonzert (21.12.1957)', position: '1', piece: 'Egmont' },
			{ concert: 'Weihnachtskonzert (20.12.1958)', position: '1', piece: 'Moldau' },
			{ concert: 'Sommerkonzert', position: '1', piece: 'Moldau' },
			{ concert: 'Sommerkonzert', position: '2', piece: 'Egmont' }
		]);
		await fill('pieceNotes', [
			{ id: 'n1', piece: 'Egmont', note: 'ohne Wiederholung', concert: 'Sommerkonzert' },
			{ id: 'n2', piece: 'Egmont', note: 'langsam' }
		]);
		await fill('partAssignments', [{ id: 'a1', who: 'Saxophon', part: 'Fagott', concert: 'Sommerkonzert' }]);
		await refreshAfterWrite();
	});

	it('takes its programme, notes and assignments along, and leaves the pieces', async () => {
		const { id } = await concertOf('Sommerkonzert');
		expect(await deletePreview(await concertOf('Sommerkonzert'))).toEqual({ program: 2, sharedWith: [], notes: 1, assignments: 1, published: false, past: true, album: 0 });
		expect(await remove(id)).toBe('deleted');
		expect((await readTab('concerts')).rows.map((row) => row.values.date)).toEqual(['1957-12-21', '1958-12-20']);
		expect((await readTab('program')).rows).toHaveLength(2);
		expect((await readTab('pieceNotes')).rows.map((row) => row.values.id)).toEqual(['n2']);
		expect((await readTab('partAssignments')).rows).toEqual([]);
		expect((await getLibrary()).pieces.map((piece) => piece.title)).toEqual(['Egmont', 'Moldau']);
	});

	it('leaves the programme with the concerts that play it too', async () => {
		await fill('concerts', [
			{ title: 'Schlosskonzert', date: '1975-07-01', sameProgramAs: 'Sommerkonzert' },
			{ title: 'Parkkonzert', date: '1975-07-02', sameProgramAs: 'Sommerkonzert' }
		]);
		await refreshAfterWrite();
		expect((await deletePreview(await concertOf('Sommerkonzert')))?.sharedWith).toEqual(['Schlosskonzert', 'Parkkonzert']);
		expect(await remove((await concertOf('Sommerkonzert')).id)).toBe('deleted');
		expect(await programOf('Schlosskonzert')).toEqual(['Moldau', 'Egmont']);
		expect(await programOf('Parkkonzert')).toEqual(['Moldau', 'Egmont']);
		expect((await concertOf('Schlosskonzert')).partners.map((partner) => partner.name)).toEqual(['Kammerchor']);
	});

	it('leaves the programme it only borrowed, also for concerts that named it as their source', async () => {
		await fill('concerts', [{ title: 'Schlosskonzert', date: '1975-07-01', sameProgramAs: 'Sommerkonzert' }]);
		await fill('concerts', [{ title: 'Parkkonzert', date: '1975-07-02', sameProgramAs: 'Schlosskonzert' }]);
		await refreshAfterWrite();
		expect((await deletePreview(await concertOf('Schlosskonzert')))?.program).toBe(0);
		expect(await remove((await concertOf('Schlosskonzert')).id)).toBe('deleted');
		expect(await programOf('Sommerkonzert')).toEqual(['Moldau', 'Egmont']);
		expect(await programOf('Parkkonzert')).toEqual(['Moldau', 'Egmont']);
	});

	// The first of a name has the id without a date: once it's gone, the next one gets that id.
	it('keeps what belongs to another concert of the same name with that one', async () => {
		const gone = await concertOf('Weihnachtskonzert', '1957-12-21');
		const other = await concertOf('Weihnachtskonzert', '1958-12-20');
		await photo(`termin:${gone.id}`);
		const theirs = await photo(`termin:${other.id}`);
		await setPublicDetails(gone.id, { text: { de: 'Das von 1957' } });
		await setPublished(other.id, true);
		await setPublicDetails(other.id, { text: { de: 'Das von 1958' } });
		await setReportScope(other, 'ours');

		expect(await remove(gone.id)).toBe('deleted');
		const left = await concertOf('Weihnachtskonzert');
		expect(left).toMatchObject({ id: gone.id, dateKey: '1958-12-20' });
		expect(left.program.map((item) => item.title)).toEqual(['Moldau']);
		expect([...(await publishedIds())]).toEqual([left.id]);
		expect(Object.fromEntries(await publicDetails())).toEqual({ [left.id]: { text: { de: 'Das von 1958' } } });
		expect(await reportScopeOf(left)).toBe('ours');
		expect((await album.photos({ album: `termin:${left.id}` })).map((one) => one.id)).toEqual([theirs.id]);
	});

	it('leaves the website', async () => {
		const { id } = await concertOf('Sommerkonzert');
		await setPublished(id, true);
		expect((await deletePreview(await concertOf('Sommerkonzert')))?.published).toBe(true);
		await remove(id);
		expect([...(await publishedIds())]).toEqual([]);
	});

	it('keeps photos and comments as an album of their own', async () => {
		const { id } = await concertOf('Sommerkonzert');
		await photo(`termin:${id}`);
		await album.addComment({ album: `termin:${id}`, email: 'mia@example.org', name: 'Mia', text: 'Schön war es' });
		expect((await deletePreview(await concertOf('Sommerkonzert')))?.album).toBe(2);
		await remove(id);
		const [own] = await album.ownAlbums();
		expect(own).toMatchObject({ title: 'Sommerkonzert', day: '1975' });
		expect(await album.photos({ album: `album:${own.id}` })).toHaveLength(1);
		expect(await album.comments(`album:${own.id}`)).toHaveLength(1);
		expect(await album.photos({ album: `termin:${id}` })).toEqual([]);
	});

	it('refuses without the right, and when the concert changed since the page was opened', async () => {
		const { id } = await concertOf('Sommerkonzert');
		expect(await remove(id, { rights: ['programme.bearbeiten'] })).toEqual({ status: 403 });
		expect(await remove(id, { version: 'older' })).toEqual({ status: 409, error: t.common.sheetChanged });
		expect((await readTab('concerts')).rows).toHaveLength(3);
	});

	// The calendar would add it again; and while it can't be read, nobody knows whether it has it.
	it('refuses a concert that is, or may be, in the calendar', async () => {
		await fill('concerts', [{ title: 'Herbstkonzert', date: '2025-11-15', eventId: 'herbst' }]);
		await refreshAfterWrite();
		calendarRead = false;
		expect(await remove('herbst')).toEqual({ status: 409, error: t.archive.remove.inCalendar });
		expect(await deletePreview(await concertOf('Herbstkonzert'))).toBeNull();
		calendarRead = true;
		events = new Map([['herbst', { id: 'herbst', type: 'konzert', displayTitle: 'Herbstkonzert', start: '2025-11-15T17:00:00Z', end: '2025-11-15T19:00:00Z', allDay: false, past: true }]]);
		expect(await remove('herbst')).toEqual({ status: 409, error: t.archive.remove.inCalendar });
		events = new Map();
		expect(await remove('herbst')).toBe('deleted');
	});
});
