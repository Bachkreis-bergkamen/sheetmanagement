import { beforeEach, describe, expect, it } from 'vitest';
import { buildRepertoire } from '#lib/repertoire/sheet.ts';
import { buildRehearsalPlan } from '#lib/rehearsals/plan.ts';
import { gridOf } from '../data-source.ts';
import { memoryStore } from '../db/memory.ts';
import { prepareImport } from '../db/schema.ts';
import { insertEvent, listEvents } from '../google/calendar.ts';
import { downloadFile, getFile, listChildren } from '../google/drive.ts';
import { demoClient, resetDemo } from './backend.ts';
import { DEMO_IDS, demoData } from './data.ts';
import { seedDemoData } from './seed.ts';

const client = demoClient();

beforeEach(() => resetDemo());

describe('the sample data', () => {
	it('passes the database’s checks, every row of it', () => {
		expect(prepareImport(Object.fromEntries(demoData(Date.now()))).skipped).toEqual([]);
	});

	it('reads from the store without problems', async () => {
		const store = memoryStore();
		await seedDemoData(store);
		const data = await store.readData();
		const grid = (key: keyof typeof data) => gridOf(key, data[key] ?? []);
		const repertoire = buildRepertoire({ pieces: grid('pieces'), concerts: grid('concerts'), program: grid('program'), ensembles: grid('ensembles') });
		expect(repertoire.problems).toEqual([]);
		// The 2nd Christmas concert plays the 1st one's programme.
		expect(repertoire.concertsByEvent.get('demo-weihnacht-2')?.program.length).toBe(5);
		// … with its guest choir, whose pieces aren't in "Stücke" and aren't problems.
		expect(repertoire.concertsByEvent.get('demo-weihnacht-2')?.partners.map((partner) => partner.name)).toEqual(['Kammerchor Musterstadt']);
		expect(buildRehearsalPlan(grid('rehearsals')).byEvent.get('demo-probe-3')?.length).toBe(2);
	});
});

describe('the fake Drive and Calendar', () => {
	it('lists folders, serves PDFs and events', async () => {
		const pieces = await listChildren(client, [DEMO_IDS.archive]);
		expect(pieces.map((f) => f.name)).toContain('Mozart KV 525 - Eine kleine Nachtmusik');
		const parts = await listChildren(client, ['demo-nachtmusik']);
		expect(parts.map((f) => f.name)).toContain('Eine kleine Nachtmusik - Geige II.pdf');
		expect((await getFile(client, parts[0].id)).name).toBe(parts[0].name);

		const pdf = await (await downloadFile(client, 'demo-nachtmusik-2')).text();
		expect(pdf.startsWith('%PDF-1.4')).toBe(true);
		expect(pdf).toContain('(Geige II)');

		const events = await listEvents(client, DEMO_IDS.calendar, { from: new Date(Date.now() - 365 * 86_400_000) });
		expect(events.map((e) => e.title)).toContain('Herbstkonzert');
	});
});

describe('demo calendar', () => {
	beforeEach(() => resetDemo());

	it('keeps an added event in memory, like Google would', async () => {
		const day = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
		const created = await insertEvent(client, DEMO_IDS.calendar, {
			summary: 'Probe Frühlingskonzert',
			location: 'Aula',
			start: { dateTime: `${day}T10:00:00`, timeZone: 'Europe/Berlin' },
			end: { dateTime: `${day}T13:00:00`, timeZone: 'Europe/Berlin' }
		});
		expect(created).toMatchObject({ title: 'Probe Frühlingskonzert', start: `${day}T10:00:00`, allDay: false, location: 'Aula' });
		const events = await listEvents(client, DEMO_IDS.calendar, { from: new Date() });
		expect(events.map((event) => event.id)).toContain(created.id);
	});
});
