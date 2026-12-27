import { describe, expect, it } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import type { CheckItem } from '#lib/repertoire/concert-check.ts';
import { planningAreas, type PlanningInput } from './planning-areas.ts';

const nothing: PlanningInput = { id: 'k1', check: null, pieces: 0, rehearsals: 0, performers: [], published: null, panels: [], tools: null };
const noTools = { canEdit: false, canPrintSet: false, suggestions: 0, jointNames: [], tickets: [] };

describe('planningAreas', () => {
	it('is empty for those who have nothing to plan', () => {
		expect(planningAreas(nothing)).toEqual([]);
		// Wishes and joint pieces go into the programme, so they need the right to edit it.
		expect(planningAreas({ ...nothing, pieces: 3, tools: { ...noTools, suggestions: 2, jointUrl: '/zusammen' } })).toEqual([]);
	});

	it('puts every point of the check into its area', () => {
		const item = (key: string, ok: boolean): CheckItem => ({ key, ok, text: key });
		const areas = planningAreas({
			...nothing,
			pieces: 7,
			rehearsals: 2,
			check: [item('program', true), item('duration', true), item('parts', false), item('plan', false), item('loans', false), item('report', false)],
			panels: ['programm']
		});
		expect(areas.map((area) => [area.key, area.open.map((point) => point.key)])).toEqual([
			['programm', []],
			['proben', ['plan']],
			['noten', ['parts', 'loans']],
			['drucken', ['report']]
		]);
		// What's done reads as the area's state.
		expect(areas[0].facts).toBe(`${t.editor.shareCount(7)} · duration`);
	});

	it('loses no point of a check it does not know yet', () => {
		const areas = planningAreas({ ...nothing, check: [{ key: 'new', ok: false, text: 'Neu' }] });
		expect(areas.flatMap((area) => area.open.map((point) => point.text))).toEqual(['Neu']);
	});

	it('offers each tool once, where it belongs', () => {
		const areas = planningAreas({
			...nothing,
			pieces: 7,
			published: true,
			panels: ['mitwirkende', 'website'],
			tools: {
				canEdit: true,
				canPrintSet: true,
				suggestions: 2,
				jointUrl: '/zusammen',
				jointNames: ['EO', 'A'],
				rehearsalPlanUrl: '/plan',
				addRehearsalUrl: '/neu',
				attendance: { href: '/anwesenheit', label: 'Montag' },
				printUrl: '/drucken',
				reportUrl: '/musikfolge',
				tickets: [{ href: '/karten', icon: 'list', text: 'Karten' }]
			}
		});
		expect(Object.fromEntries(areas.map((area) => [area.key, [area.action?.href, ...area.links.map((link) => link.href)]]))).toEqual({
			programm: ['/kalender/k1/programm', '/kalender/k1/programm#vorschlaege', '/zusammen'],
			proben: ['/plan', '/neu', '/anwesenheit'],
			noten: [undefined, '/kalender/k1/stimmensatz'],
			mitwirkende: [undefined],
			website: [undefined, '/karten'],
			drucken: [undefined, '/drucken', '/musikfolge']
		});
		expect(areas.find((area) => area.key === 'website')?.title).toBe(t.concert.areas.websiteAndTickets);
	});
});
