import { describe, expect, it } from 'vitest';
import { headsOf, inked, itemsOf, type Bar, type Item } from './part-bars.ts';
import { layout, PAGE, STAFF, TITLE, type LineOut } from './part-layout.ts';
import type { Strip, Word } from './part-strip.ts';

const GAP = 14;
const TOP = 100;
const HEIGHT = 260;
const BAR = 300;
const HEAD = 76;

type Sign = 'notes' | 'rest' | 'empty';

/** A line cut from a score, drawn: clef (a block), `sharps`, and bars of notes or rest. */
function strip(bars: Sign[], { sharps = 1, words = [] as Word[] } = {}): Strip {
	const width = HEAD + bars.length * BAR + 4;
	const greys = new Uint8Array(width * HEIGHT).fill(255);
	const fill = (x: number, y: number, w: number, h: number) => {
		for (let row = Math.round(y); row < y + h; row++) greys.fill(0, row * width + Math.round(x), row * width + Math.round(x + w));
	};
	for (let line = 0; line < 5; line++) fill(0, TOP + line * GAP - 1, width, 3);
	fill(0, TOP, 3, 4 * GAP);
	fill(12, TOP + 4, 22, 3 * GAP);
	for (let i = 0; i < sharps; i++) fill(42 + i * 15, TOP + (i % 2 ? 1.5 : 0) * GAP - 1.4 * GAP, 11, 2.8 * GAP);
	bars.forEach((sign, i) => {
		const x = HEAD + i * BAR;
		fill(x + BAR - 3, TOP, 3, 4 * GAP);
		if (sign === 'rest') fill(x + BAR / 2 - 9, TOP + GAP, 18, 8);
		if (sign === 'notes') for (let n = 0; n < 4; n++) fill(x + 30 + n * 60, TOP + GAP * 1.5, 16, 13);
	});
	return {
		width,
		height: HEIGHT,
		staff: { x: 0, y: 0, width, height: HEIGHT, greys },
		words,
		gap: GAP,
		key: HEAD / GAP,
		pad: 0,
		bars: bars.map((_, i) => HEAD + (i + 1) * BAR - 1),
		top: new Float32Array(width).fill(TOP),
		bottom: new Float32Array(width).fill(TOP + 4 * GAP)
	};
}
const word = (x: number, width: number, height: number, more: Partial<Word> = {}): Word => ({ x, y: 10, width, height, greys: new Uint8Array(width * height), kept: true, above: true, ...more });
const items = (...strips: (Strip | { rest: number })[]) => itemsOf(strips.map((each) => ('rest' in each ? each : inked(each))));
const short = (list: Item[]) => list.map((item) => ('rest' in item ? item.rest : 'bar'));

describe('the bars of a part', () => {
	it('makes one rest of several bars of rest, across the lines of the score', () => {
		expect(short(items(strip(['notes', 'rest', 'rest']), strip(['rest', 'rest']), { rest: 7 }, strip(['rest', 'notes'])))).toEqual(['bar', 12, 'bar']);
	});

	it('keeps a bar that is not a whole rest: an empty one, notes, another sign', () => {
		expect(short(items(strip(['empty', 'notes', 'rest'])))).toEqual(['bar', 'bar', 1]);
	});

	it('begins a new rest at a rehearsal letter, but not at a bar number', () => {
		const letter = word(HEAD + BAR * 2 - 14, 30, 34);
		const number = word(4, 16, 17);
		const found = items(strip(['notes', 'rest', 'rest', 'rest'], { words: [letter] }), strip(['rest', 'rest'], { words: [number] }));
		expect(short(found)).toEqual(['bar', 1, 4]);
		expect(found[2]).toHaveProperty('over');
	});

	it('leaves a bar of rest alone that a sign under the staff belongs to', () => {
		const sign = word(HEAD + 40, 20, 20, { above: false, y: TOP + 6 * GAP });
		expect(short(items(strip(['rest', 'rest'], { words: [sign] })))).toEqual(['bar', 1]);
	});

	it('starts a new line where the key changes, and parts no line in which that happens', () => {
		const found = items(strip(['notes', 'notes']), strip(['notes', 'rest']), strip(['notes', 'notes'], { sharps: 2 })) as Bar[];
		expect(found.map((bar) => bar.breaks)).toEqual([false, false, false, false, true, false]);
		expect(found.map((bar) => bar.stuck)).toEqual([false, false, true, true, false, false]);
	});

	it('never counts ink as empty staff', () => {
		const line = inked(strip(['notes']));
		const [bar] = itemsOf([line]) as Bar[];
		for (const run of bar.runs.filter(({ empty }) => empty)) for (let x = run.from; x < run.to; x++) for (let y = 0; y < line.height; y++) expect(line.greys[y * line.width + x]).toBeGreaterThan(170);
	});
});

describe('clef and key', () => {
	it('counts the sharps by their places', () => {
		expect(headsOf([strip(['notes'], { sharps: 2 }), strip(['notes'], { sharps: 2 })]).map((head) => head.sign)).toEqual(['treble 2 sharp', 'treble 2 sharp']);
	});

	it('begins a new line where the key changes', () => {
		const lines = [strip(['notes', 'notes']), strip(['notes', 'notes'], { sharps: 2 }), strip(['notes', 'notes'], { sharps: 2 })];
		const heads = headsOf(lines);
		const found = itemsOf(lines.map((each, i) => inked(each, heads[i])));
		expect(found.map((item) => 'runs' in item && item.breaks)).toEqual([false, false, true, false, false, false]);
	});
});

describe('the pages of a part', () => {
	const pagesOf = (...strips: Strip[]) => {
		const lines = strips.map((each) => inked(each));
		return layout(lines, itemsOf(lines));
	};
	const many = (n: number) => Array.from({ length: n }, () => strip(['notes', 'notes', 'notes', 'notes', 'notes']));

	it('sets the staves at one distance and stays on the page', () => {
		const pages = pagesOf(...many(40));
		expect(pages.length).toBeGreaterThan(1);
		for (const [n, page] of pages.entries()) {
			const steps = page.slice(1).map((line, i) => line.y - page[i].y);
			expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.01);
			expect(page[0].y).toBeGreaterThanOrEqual(PAGE.top + (n ? 0 : TITLE));
			expect(page.at(-1)!.y + STAFF).toBeLessThanOrEqual(PAGE.height - PAGE.bottom);
		}
		// Printed parts have about a dozen staves on a page.
		expect(pages[1].length).toBeGreaterThanOrEqual(12);
	});

	it('fills every line to the margin, and keeps every bar once and in order', () => {
		const lines = pagesOf(...many(9)).flat();
		for (const line of lines.slice(0, -1)) expect(line.width).toBeCloseTo(PAGE.width - 2 * PAGE.margin, 1);
		const notes = (line: LineOut) => line.pieces.filter((piece) => piece.from >= HEAD).map((piece) => piece.line * 10_000 + piece.from);
		const all = lines.flatMap(notes);
		expect(all).toEqual([...all].sort((a, b) => a - b));
		expect(new Set(all).size).toBe(all.length);
		expect(lines.every((line) => line.pieces[0].from === 0)).toBe(true);
	});

	it('pushes lines apart only where a word needs the room', () => {
		const strips = many(8);
		strips[4] = strip(['notes', 'notes', 'notes', 'notes', 'notes'], { words: [word(HEAD + 20, 40, 90, { above: false, y: TOP + 6 * GAP })] });
		const [page] = pagesOf(...strips);
		const steps = page.slice(1).map((line, i) => Math.round((line.y - page[i].y) * 10));
		expect(new Set(steps).size).toBeLessThanOrEqual(2);
	});

	it('sets a part that is nothing but rest', () => {
		expect(layout([{ rest: 20 }], itemsOf([{ rest: 20 }])).flat()[0].rests).toMatchObject([{ rest: 20 }]);
	});
});
