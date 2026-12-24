import { describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import type { ShownEvent } from '#lib/events/schedule.ts';

/** Which dates someone sees, and which of them ask for an answer: planners see more than they're asked. */

vi.mock('./env.ts', async (original) => ({ ...(await original<object>()), isOn: () => true }));
vi.mock('./repertoire.ts', () => ({ getAccessList: async () => ({ membersByEmail: new Map([['leo@x.org', { orchestras: ['EO', 'A'] }]]) }) }));

const { askedDates, shownDates } = await import('./library.ts');

const library = { concertsById: new Map() };
const as = (email: string, ...rights: Right[]) => ({ access: { user: { email, name: '' }, rights: new Set(rights) } }) as unknown as App.Locals;
const date = (type: string, orchestra?: string) => ({ id: `${type}-${orchestra}`, type, orchestra, title: '', displayTitle: '' }) as unknown as ShownEvent;
const dates = [date('probe', 'A'), date('probe', 'B'), date('generalprobe', 'B'), date('probe'), date('konzert', 'B')];
const ids = (test: (event: ShownEvent) => boolean) => dates.filter(test).map((event) => event.id);

describe('dates that wait for an answer', () => {
	const own = ['probe-A', 'probe-undefined', 'konzert-B'];

	it('are the ones a member sees', async () => {
		expect(ids(await shownDates(library, as('leo@x.org')))).toEqual(own);
		expect(ids(await askedDates(library, as('leo@x.org')))).toEqual(own);
	});

	it('leave out the rehearsals a planner only sees to plan them', async () => {
		const planner = as('leo@x.org', 'termine.planen');
		expect(ids(await shownDates(library, planner))).toHaveLength(dates.length);
		expect(ids(await askedDates(library, planner))).toEqual(own);
	});
});
