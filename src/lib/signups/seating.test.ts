import { describe, expect, it } from 'vitest';
import { layoutSeating, type SeatingFamily } from '#lib/music/seating.ts';
import { applyChange, initialsOf, mergeBesetzung, NO_EDITS, readEdits, rosterFromSignups, sectionsFromSignups, type SeatedPerson } from './seating.ts';

const FAMILIES: Record<string, SeatingFamily> = {
	Geige: 'streicher',
	Viola: 'streicher',
	Violoncello: 'streicher',
	Flöte: 'holz',
	Oboe: 'holz',
	Horn: 'blech'
};
const base = {
	familyOf: (name: string) => FAMILIES[name],
	partName: (instrument: string, number?: number) => (number ? `${instrument} ${number}` : instrument),
	order: ['Flöte', 'Oboe', 'Horn', 'Geige', 'Viola', 'Violoncello'],
	withMaybe: true
};
const person = (name: string, instrument: string, number?: number, answer: 'yes' | 'maybe' = 'yes'): SeatedPerson => ({ name, instrument, number, answer });

describe('rosterFromSignups', () => {
	it('splits the violins by part and keeps every other instrument as one section, in the orchestra’s order', () => {
		const roster = rosterFromSignups({
			...base,
			needed: [],
			people: [person('Cleo', 'Violoncello'), person('Anna', 'Geige', 2), person('Ben', 'Geige', 1), person('Dora', 'Flöte', 2), person('Emil', 'Flöte', 1)]
		});
		expect(roster.map((section) => section.id)).toEqual(['Flöte', 'Geige:1', 'Geige:2', 'Violoncello']);
		expect(roster[0].chairs.map((chair) => chair.name)).toEqual(['Emil', 'Dora']);
	});

	it('puts the sure ones before the maybes, and leaves the maybes out on request', () => {
		const people = [person('Zoe', 'Viola'), person('Adam', 'Viola', undefined, 'maybe'), person('Mia', 'Viola')];
		expect(rosterFromSignups({ ...base, needed: [], people })[0].chairs.map((chair) => chair.name)).toEqual(['Mia', 'Zoe', 'Adam']);
		expect(
			rosterFromSignups({
				...base,
				withMaybe: false,
				needed: [],
				people
			})[0].chairs.map((chair) => chair.name)
		).toEqual(['Mia', 'Zoe']);
	});

	it('adds an empty chair for each needed part nobody plays', () => {
		const roster = rosterFromSignups({
			...base,
			needed: [
				{ instrument: 'Oboe', numbers: [1, 2] },
				{ instrument: 'Flöte', numbers: [1, 2] },
				{ instrument: 'Horn', numbers: [] },
				{ instrument: 'Viola', numbers: [] },
				{ instrument: 'Geige', numbers: [1, 2] }
			],
			people: [person('Ina', 'Flöte', 2), person('Jo', 'Geige', 1)]
		});
		const empty = roster.flatMap((section) => section.chairs.filter((chair) => !chair.name).map((chair) => chair.part));
		expect(empty).toEqual(['Flöte 1', 'Oboe 1', 'Oboe 2', 'Horn', 'Geige 2', 'Viola']);
	});

	it('lets players without a part number fill the gaps', () => {
		const roster = rosterFromSignups({
			...base,
			needed: [{ instrument: 'Oboe', numbers: [1, 2] }],
			people: [person('Kai', 'Oboe')]
		});
		expect(roster[0].chairs).toEqual([{ name: 'Kai', answer: 'yes', part: 'Oboe' }, { part: 'Oboe 2' }]);
	});

	it('counts violinists without a part for both violin sections', () => {
		const roster = rosterFromSignups({
			...base,
			needed: [{ instrument: 'Geige', numbers: [1, 2] }],
			people: [person('Lu', 'Geige')]
		});
		expect(roster.map((section) => section.id)).toEqual(['Geige']);
	});

	it('leaves soloists out of what is needed', () => {
		expect(
			rosterFromSignups({
				...base,
				needed: [{ instrument: 'Horn', numbers: [], solo: true }],
				people: []
			})
		).toEqual([]);
	});
});

describe('sectionsFromSignups', () => {
	const options = {
		...base,
		abbr: (name: string) => name.slice(0, 2),
		chairTitle: (chair: { name?: string; part: string }) => chair.name ?? `${chair.part}: niemand`,
		sectionTitle: base.partName,
		initials: initialsOf
	};

	it('gives every chair its person, marks maybes and rings the empty ones', () => {
		const sections = sectionsFromSignups({
			...options,
			needed: [{ instrument: 'Oboe', numbers: [1, 2] }],
			people: [person('Kai Brandt', 'Oboe', 1), person('Lena Ott', 'Geige', 1, 'maybe')]
		});
		const oboe = sections.find((section) => section.id === 'Oboe')!;
		expect(oboe.warn).toBe(true);
		expect(oboe.chairs).toEqual([
			{ warn: false, title: 'Kai Brandt', mark: 'KB' },
			{ warn: true, title: 'Oboe 2: niemand' }
		]);
		const violins = sections.find((section) => section.id === 'Geige:1')!;
		expect(violins.label).toBe('Ge 1');
		expect(violins.chairs?.[0].tentative).toBe(true);
	});

	it('lays out with one seat per chair', () => {
		const sections = sectionsFromSignups({
			...options,
			needed: [{ instrument: 'Horn', numbers: [] }],
			people: [person('A B', 'Geige', 1), person('C D', 'Geige', 1), person('E F', 'Flöte')]
		});
		const plan = layoutSeating(sections);
		expect(plan.seats).toHaveLength(4);
		expect(plan.seats.filter((seat) => seat.mark)).toHaveLength(3);
		expect(plan.seats.find((seat) => seat.section === 'Horn')?.warn).toBe(true);
	});
});

describe('mergeBesetzung', () => {
	it('joins the pieces’ part numbers per instrument and drops soloists', () => {
		expect(
			mergeBesetzung([
				[
					{ instrument: 'Flöte', numbers: [1] },
					{ instrument: 'Horn', numbers: [], solo: true }
				],
				[
					{ instrument: 'Flöte', numbers: [2, 1] },
					{ instrument: 'Viola', numbers: [] }
				]
			])
		).toEqual([
			{ instrument: 'Flöte', numbers: [1, 2] },
			{ instrument: 'Viola', numbers: [] }
		]);
	});
});

describe('initialsOf', () => {
	it('takes the first and last name’s first letters', () => {
		expect(initialsOf('Anna Beate Meyer')).toBe('AM');
		expect(initialsOf('Jan-Ole Peters')).toBe('JP');
		expect(initialsOf('Cher')).toBe('CH');
		expect(initialsOf('  ')).toBe('');
	});
});

describe('edits by hand', () => {
	const instruments = new Set(['Geige', 'Viola', 'Flöte', 'Oboe']);

	it('puts people down by hand as sure, in their section', () => {
		const roster = rosterFromSignups({ ...base, needed: [{ instrument: 'Oboe', numbers: [] }], people: [], edits: { people: [{ id: 'a', name: 'Gast', instrument: 'Oboe' }], free: [] } });
		expect(roster[0].chairs).toEqual([{ name: 'Gast', answer: 'yes', part: 'Oboe', manual: 'a' }]);
	});

	it('keeps chairs free where they were put, also in a section nobody plays', () => {
		const roster = rosterFromSignups({
			...base,
			needed: [],
			people: [person('A', 'Viola'), person('B', 'Viola'), person('C', 'Viola')],
			edits: {
				people: [],
				free: [
					{ id: 'f1', section: 'Viola', at: 2 },
					{ id: 'f2', section: 'Geige:2', at: 5 }
				]
			}
		});
		expect(roster.find((section) => section.id === 'Viola')!.chairs.map((chair) => chair.name ?? chair.free)).toEqual(['A', 'B', 'f1', 'C']);
		expect(roster.find((section) => section.id === 'Geige:2')!.chairs).toEqual([{ part: 'Geige 2', free: 'f2' }]);
	});

	it('draws a free chair neither ringed nor with a player', () => {
		const [section] = sectionsFromSignups({
			...base,
			abbr: (name) => name,
			chairTitle: () => '',
			sectionTitle: base.partName,
			needed: [],
			people: [person('A B', 'Viola')],
			edits: { people: [], free: [{ id: 'f', section: 'Viola', at: 0 }] }
		});
		expect(section.warn).toBe(false);
		expect(section.chairs?.map((chair) => [chair.warn, !!chair.free])).toEqual([
			[false, true],
			[false, false]
		]);
	});

	it('reads only what fits from the store', () => {
		expect(readEdits(undefined, instruments)).toEqual(NO_EDITS);
		expect(
			readEdits(
				{
					people: [{ id: 'a', name: ' Gast ', instrument: 'Oboe', number: 2 }, { id: 'b', name: 'X', instrument: 'Dudelsack' }, { name: 'ohne id', instrument: 'Oboe' }, 'kaputt'],
					free: [{ id: 'f', section: 'Geige:1', at: 3 }, { id: 'g', section: 'Harfe', at: 1 }, { id: 'h', section: 'Viola', at: -2 }]
				},
				instruments
			)
		).toEqual({
			people: [{ id: 'a', name: 'Gast', instrument: 'Oboe', number: 2 }],
			free: [
				{ id: 'f', section: 'Geige:1', at: 3 },
				{ id: 'h', section: 'Viola', at: 0 }
			]
		});
	});

	it('makes one change at a time', () => {
		let edits = applyChange(NO_EDITS, { kind: 'addPerson', id: 'a', name: 'Gast', instrument: 'Oboe' })!;
		edits = applyChange(edits, { kind: 'addFree', id: 'f', section: 'Viola', at: 1 })!;
		edits = applyChange(edits, { kind: 'moveFree', id: 'f', by: -1 })!;
		expect(edits.free).toEqual([{ id: 'f', section: 'Viola', at: 0 }]);
		expect(applyChange(edits, { kind: 'moveFree', id: 'f', by: -1 })!.free[0].at).toBe(0);
		expect(applyChange(edits, { kind: 'removePerson', id: 'nope' })).toBeNull();
		expect(applyChange(edits, { kind: 'addPerson', id: 'b', name: '  ', instrument: 'Oboe' })).toBeNull();
		edits = applyChange(applyChange(edits, { kind: 'removePerson', id: 'a' })!, { kind: 'removeFree', id: 'f' })!;
		expect(edits).toEqual(NO_EDITS);
	});
});
