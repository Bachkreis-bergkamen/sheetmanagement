import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { commonScale, fixPdf, pdfMatrix, planPages, suggestFix, turnBox, wantsEvenMargins, wrongPages, type Matrix, type PageFix } from './scan-fix.ts';
import { placer, type Turn } from './scan-look.ts';

const A4 = { width: 595, height: 842 };
const at = ([a, b, c, d, e, f]: Matrix, x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];
const near = (one: number[], two: number[]) => one.forEach((value, i) => expect(value).toBeCloseTo(two[i], 6));
const full = { left: 0.05, top: 0.05, right: 0.95, bottom: 0.95 };

describe('the plan for the pages', () => {
	it.each([0, 90, 180, 270] as Turn[])('moves the page as the measuring turned it (%i)', (turn) => {
		const [plan] = planPages([A4], [{ turn, angle: -2.3 }], false);
		expect([plan.width, plan.height]).toEqual(turn % 180 ? [842, 595] : [595, 842]);
		for (const [x, y] of [[0, 0], [100, 700], [595, 842]]) near(at(plan.matrix, x, y), placer(595, 842, turn, -2.3)(x, y));
	});

	it('leaves a page alone that lies right', () => {
		expect(planPages([A4], [{ turn: 0, angle: 0 }], false)[0].changed).toBe(false);
		expect(planPages([A4], [{ turn: 0, angle: 0.4 }], false)[0].changed).toBe(true);
	});

	it('gives all pages one size, the largest that fits every one, and centres them', () => {
		const fixes: PageFix[] = [
			{ turn: 0, angle: 0, box: { left: 0.2, top: 0.15, right: 0.9, bottom: 0.8 } },
			// The last page: two staves at the top.
			{ turn: 0, angle: 0, box: { left: 0.2, top: 0.1, right: 0.8, bottom: 0.3 } }
		];
		const scale = commonScale([A4, A4], fixes);
		expect(scale).toBeGreaterThan(1.2);
		const plans = planPages([A4, A4], fixes, true);
		for (const [i, { matrix }] of plans.entries()) {
			const { left, right, top, bottom } = fixes[i].box!;
			const [l, t] = at(matrix, left * 595, top * 842);
			const [r, b] = at(matrix, right * 595, bottom * 842);
			expect(l).toBeCloseTo(595 - r, 6);
			expect((r - l) / ((right - left) * 595)).toBeCloseTo(scale, 6);
			expect(Math.min(l, t)).toBeGreaterThan(20);
			expect(b).toBeLessThan(842 - 20);
		}
		// Still at the top, not in the middle of the page.
		expect(at(plans[1].matrix, 0, 0.1 * 842)[1]).toBeCloseTo(84.2, 1);
	});

	it('makes music that runs into the edge smaller', () => {
		const [plan] = planPages([A4], [{ turn: 0, angle: 0, box: { left: 0, top: 0.02, right: 1, bottom: 1 } }], true);
		expect(at(plan.matrix, 0, 0)[0]).toBeGreaterThan(20);
		expect(at(plan.matrix, 595, 842)[1]).toBeLessThan(842 - 20);
	});

	it('suggests what can be seen', () => {
		expect(suggestFix({ turn: 0, angle: 0.2, staves: true })).toEqual({ turn: 0, angle: 0 });
		expect(suggestFix({ turn: 90, angle: -1.5, staves: true })).toEqual({ turn: 90, angle: -1.5 });
		expect(wrongPages([{ turn: 0, angle: 0.1, staves: true }, { turn: 0, angle: 1, staves: true }, { turn: 270, angle: 0, staves: true }])).toEqual([2, 3]);
		expect(wantsEvenMargins([A4], [{ turn: 0, angle: 0, box: full }])).toBe(false);
		expect(wantsEvenMargins([A4], [{ turn: 0, angle: 0, box: { ...full, left: 0.2 } }])).toBe(true);
		expect(wantsEvenMargins([A4], [{ turn: 0, angle: 0, box: { ...full, left: 0 } }])).toBe(true);
		expect(wantsEvenMargins([A4], [{ turn: 0, angle: 0, box: null }])).toBe(false);
	});
});

describe('the new PDF', () => {
	it('puts the corners where the plan says, whatever crop box and rotation the page had', () => {
		const box = { x: 10, y: 20, width: 400, height: 600 };
		const [plain] = planPages([{ width: 400, height: 600 }], [{ turn: 0, angle: 0 }], false);
		// Top left of the page as shown: x 0, and all the way up.
		near(at(pdfMatrix(plain, box, 0), 10, 620), [0, 600]);
		near(at(pdfMatrix(plain, box, 0), 410, 20), [400, 0]);
		const [side] = planPages([{ width: 600, height: 400 }], [{ turn: 0, angle: 0 }], false);
		// Shown turned by 90°: the bottom left corner is at the top left.
		near(at(pdfMatrix(side, box, 90), 10, 20), [0, 400]);
		near(at(pdfMatrix(side, box, 90), 410, 620), [600, 0]);
		near(at(pdfMatrix(side, box, 270), 410, 620), [0, 400]);
	});

	it('keeps the pages in order and copies those that stay', async () => {
		const source = await PDFDocument.create();
		const { width, height } = A4;
		for (let i = 0; i < 3; i++) source.addPage([width, height]).drawText(`Seite ${i + 1}`);
		source.getPage(1).setRotation(degrees(90));
		const loaded = await PDFDocument.load(await source.save());
		const plans = planPages([A4, { width: height, height: width }, A4], [{ turn: 0, angle: 0 }, { turn: 270, angle: 0 }, { turn: 0, angle: 1.5 }], false);
		const doc = await PDFDocument.load(await fixPdf(loaded, plans));
		expect(doc.getPages().map((page) => [page.getWidth(), page.getHeight(), page.getRotation().angle])).toEqual([[width, height, 0], [width, height, 0], [width, height, 0]]);
	});

	it('puts a cleaned page in place of the scan, and only of that one', async () => {
		const source = await PDFDocument.create();
		for (let i = 0; i < 2; i++) source.addPage([595, 842]);
		const clean = { width: 8, height: 1, data: new Uint8Array([1, 2, 3]) };
		const plans = planPages([A4, A4], [{ turn: 0, angle: 0, clean }, { turn: 0, angle: 0 }], false);
		expect(plans.map((plan) => plan.changed)).toEqual([true, false]);
		const doc = await PDFDocument.load(await fixPdf(await PDFDocument.load(await source.save()), plans));
		const pictures = doc.context.enumerateIndirectObjects().filter(([, object]) => String(object).includes('/Subtype /Image'));
		expect(pictures).toHaveLength(1);
		expect(String(pictures[0][1])).toMatch(/\/BitsPerComponent 1[^]*\/Filter \/FlateDecode|\/Filter \/FlateDecode[^]*\/BitsPerComponent 1/);
		expect(doc.getPages().map((page) => page.getSize())).toEqual([A4, A4]);
	});

	it('cuts a page to its frame, or shows only the frame on a page as large as the others', async () => {
		const crop = { left: 0.1, top: 0.2, right: 0.6, bottom: 0.7 };
		const [cut] = planPages([A4], [{ turn: 0, angle: 0, crop }], false);
		near([cut.width, cut.height], [297.5, 421]);
		near(at(cut.matrix, 59.5, 168.4), [0, 0]);
		const [kept] = planPages([A4], [{ turn: 0, angle: 0, crop, box: crop }], true);
		expect([kept.width, kept.height]).toEqual([595, 842]);
		// The frame moves and grows with the music in it.
		near([kept.clip!.x, kept.clip!.y], at(kept.matrix, 59.5, 168.4));
		near([kept.clip!.x + kept.clip!.width, kept.clip!.y + kept.clip!.height], at(kept.matrix, 357, 589.4));
		const source = await PDFDocument.create();
		source.addPage([595, 842]).drawText('Seite');
		for (const plan of [cut, kept]) {
			const doc = await PDFDocument.load(await fixPdf(await PDFDocument.load(await source.save()), [plan]));
			near([doc.getPage(0).getWidth(), doc.getPage(0).getHeight()], [plan.width, plan.height]);
		}
	});

	it('turns a frame with its page', () => {
		const crop = { left: 0.1, top: 0.2, right: 0.6, bottom: 0.7 };
		const once = turnBox(crop, 90);
		near([once.left, once.top, once.right, once.bottom], [0.3, 0.1, 0.8, 0.6]);
		const back = turnBox(once, 270);
		near([back.left, back.top, back.right, back.bottom], [0.1, 0.2, 0.6, 0.7]);
	});
});
