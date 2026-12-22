import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Guest ensembles and organiser are saved to the concert shown, also when others have its name. */

type Values = Record<string, string>;
let rows: Values[] = [];
const concertsById = new Map<string, unknown>();

vi.mock('#lib/server/library.ts', async (original) => ({
	...(await original<typeof import('#lib/server/library.ts')>()),
	getLibrary: async () => ({ concertsById })
}));
vi.mock('#lib/server/sheet-writes.ts', async (original) => ({
	...(await original<typeof import('#lib/server/sheet-writes.ts')>()),
	readTab: async () => ({ rows: rows.map((values, i) => ({ row: i + 2, values: { ...values } })), missing: [] }),
	updateRecord: async (_key: string, _table: unknown, row: number, values: Values) => {
		Object.assign(rows[row - 2], values);
	},
	refreshAfterWrite: async () => {}
}));

const { actions } = await import('./+page.server.ts');

const save = (id: string) => {
	const body = new FormData();
	body.append('partner', 'KCH');
	body.set('organizer', 'Stadt');
	const request = new Request('http://localhost/', { method: 'POST', body });
	return (actions.partners as any)({ request, params: { id }, locals: { access: { rights: new Set(['programme.bearbeiten']) } } });
};

/** A concert as the library has it, from its row in "Konzerte". */
const show = (id: string, row: Values) =>
	concertsById.set(id, { id, sheet: { title: row.title, dateText: row.date, eventId: row.eventId || undefined } });

describe('saving who plays along', () => {
	beforeEach(() => {
		concertsById.clear();
		rows = [
			{ title: 'Adventskonzert', date: '2024-12-08', eventId: '' },
			{ title: 'Adventskonzert', date: '2025-12-07', eventId: '' },
			{ title: 'Adventskonzert', date: '2026-12-06', eventId: 'event-2026' }
		];
		rows.forEach((row, i) => show(`c${i}`, row));
	});

	it.each([0, 1, 2])('writes to its own row among concerts of the same name (%i)', async (index) => {
		expect(await save(`c${index}`)).toEqual({ partnersSaved: true });
		expect(rows.map((row) => row.partners)).toEqual([0, 1, 2].map((i) => (i === index ? 'KCH' : undefined)));
		expect(rows[index].organizer).toBe('Stadt');
	});

	it("writes nothing when the concert's own row is gone", async () => {
		rows.splice(1, 1);
		expect(await save('c1')).toMatchObject({ status: 409 });
		expect(rows.some((row) => row.partners)).toBe(false);
	});
});
