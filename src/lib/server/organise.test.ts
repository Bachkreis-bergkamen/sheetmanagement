import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import { ALL_ON } from '#lib/features.ts';
import { PAGES } from '#lib/pages.ts';

/** The organisers' dashboard (/verwaltung): which tools and shortcuts someone gets, by right and feature. */

const features = { ...ALL_ON };
vi.mock('./env.ts', () => ({ features: () => features }));
vi.mock('./event-page/check.ts', () => ({}));
vi.mock('./duties.ts', () => ({ DUTY_RIGHT: 'dienste.verwalten' }));
vi.mock('./library.ts', () => ({}));
vi.mock('./members.ts', () => ({}));
vi.mock('./signups.ts', () => ({}));
vi.mock('./todo.ts', () => ({}));
const { dateTools, shortcuts } = await import('./organise.ts');

const concert = { id: 'k 1', type: 'konzert' as const, daysUntil: 20, rehearsalIds: ['p1'], concertId: undefined };
const rehearsal = { id: 'p1', type: 'probe' as const, daysUntil: 0, rehearsalIds: [], concertId: 'k 1' };
const all = new Set<Right>(['programme.bearbeiten', 'anwesenheit.erfassen', 'anmeldungen.sehen', 'dienste.verwalten', 'karten.verwalten']);
const pages = (links: { href: string }[]) => links.map((link) => link.href.split('/').at(-1));

beforeEach(() => void Object.assign(features, ALL_ON));

describe('dateTools', () => {
	it('gives a concert its own tools', () => {
		expect(pages(dateTools(concert, all))).toEqual(['programm', 'probenplan', 'bestuhlung', 'dienste', 'karten']);
		expect(dateTools(concert, all)[0].href).toBe('/kalender/k%201/programm');
	});

	it('puts open piece wishes beside the programme, for whoever plans it', () => {
		const wishes = '/kalender/k%201/programm#vorschlaege';
		expect(dateTools(concert, all, 2)[1]).toMatchObject({ href: wishes, label: '2 Stückwünsche' });
		expect(dateTools(concert, new Set<Right>(['anmeldungen.sehen']), 2).map((tool) => tool.href)).not.toContain(wishes);
		expect(dateTools(concert, all).map((tool) => tool.href)).not.toContain(wishes);
	});

	it("gives a rehearsal its concert's plan, and attendance from the day itself", () => {
		expect(dateTools(rehearsal, all).map((tool) => tool.href)).toEqual(['/kalender/k%201/probenplan', '/kalender/p1/anwesenheit', '/kalender/p1/dienste']);
		expect(pages(dateTools({ ...rehearsal, daysUntil: 1 }, all))).not.toContain('anwesenheit');
	});

	it('leaves out the plan where there is nothing to plan', () => {
		expect(pages(dateTools({ ...concert, rehearsalIds: [] }, all))).not.toContain('probenplan');
		expect(pages(dateTools({ ...rehearsal, concertId: undefined }, all))).not.toContain('probenplan');
	});

	it('asks for the same right and feature as the page behind each tool', () => {
		for (const event of [concert, rehearsal])
			for (const tool of dateTools(event, all)) {
				const page = PAGES[`/kalender/[id]/${tool.href.split('/').at(-1)}` as '/kalender/[id]/karten'];
				if (page.rights) expect(dateTools(event, new Set([...all].filter((right) => !(page.rights as readonly Right[]).includes(right)))).map((one) => one.href)).not.toContain(tool.href);
				if (page.feature) {
					features[page.feature] = false;
					expect(dateTools(event, all).map((one) => one.href)).not.toContain(tool.href);
					features[page.feature] = true;
				}
			}
		expect(dateTools(concert, new Set<Right>(['ansehen']))).toEqual([]);
	});
});

describe('shortcuts', () => {
	const locals = (rights: Right[], auth: 'on' | 'off' = 'on') => ({ auth, access: { rights: new Set(rights) } }) as unknown as App.Locals;

	it('offers only what the person may add', () => {
		expect(shortcuts(locals(['mitglieder.verwalten', 'termine.planen', 'eltern.informieren'])).map((one) => one.href)).toEqual(['/admin?einladen#einladen', '/kalender?neu#termin', '/eltern/mitteilungen']);
		expect(shortcuts(locals(['termine.planen']))).toHaveLength(1);
		expect(shortcuts(locals(['mitglieder.verwalten'], 'off'))).toEqual([]);
	});

	it("leaves out the parents while their area is off", () => {
		features.parents = false;
		expect(shortcuts(locals(['eltern.informieren']))).toEqual([]);
	});
});
