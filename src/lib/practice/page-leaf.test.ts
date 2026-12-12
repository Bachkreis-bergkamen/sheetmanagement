import { describe, expect, it } from 'vitest';
import { leafFrames, spreadFrames } from './page-leaf.ts';
import { ASIDE, lying, pileFor } from './score-layout.ts';

describe('leafFrames', () => {
	it('turning on: the old page goes aside and under the pile, the next one straightens up', () => {
		const frames = leafFrames(2, 3, 5, false);
		const rest = pileFor(3, 5).find((under) => under.number === 2)!;
		const was = pileFor(2, 5).find((under) => under.number === 3)!;
		expect(frames.ghost.map((frame) => frame.transform)).toEqual(['none', ASIDE, ASIDE, lying(rest)]);
		expect(frames.ghost.at(-1)!.zIndex).toBe(0);
		expect(frames.sheet).toEqual([{ transform: lying(was) }, { transform: 'none' }]);
		expect(frames.sheetTiming).toMatchObject({ delay: 120, fill: 'backwards' });
	});

	it('turning back: the sheet at the back is pulled out and laid on top', () => {
		const frames = leafFrames(3, 2, 5, false);
		expect(frames.sheet.map((frame) => frame.transform)).toEqual([lying(pileFor(3, 5).find((under) => under.number === 2)!), ASIDE, ASIDE, 'none']);
		expect(frames.sheet.at(-1)!.zIndex).toBe(7);
	});

	it('fades the old page out where there is no pile, at the width or zoomed', () => {
		const frames = leafFrames(2, 3, 5, true);
		expect(frames.ghost.at(-1)).toMatchObject({ transform: 'none', opacity: 0 });
	});
});

describe('spreadFrames', () => {
	const box = (number: number, x: number) => ({ number, x, width: 500, height: 700 });

	it('slides the page both spreads share across to its new place', () => {
		// Pages 2 and 3 on, to 3 and 4: page 3 moves from the right to the left.
		const frames = spreadFrames(2, 3, [box(2, 0), box(3, 500)], [box(3, 0), box(4, 500)], 1000)!;
		expect(frames.moving).toBe(3);
		expect(frames.going).toBe(2);
		expect(frames.slide[0]).toMatchObject({ left: '50%', width: '50%' });
		expect(frames.slide.at(-1)).toMatchObject({ left: '0%', width: '50%' });
	});

	it('back, the shared page slides from the left to the right', () => {
		const frames = spreadFrames(3, 2, [box(3, 0), box(4, 500)], [box(2, 0), box(3, 500)], 1000)!;
		expect(frames.moving).toBe(3);
		expect(frames.going).toBe(4);
		expect(frames.slide.at(-1)).toMatchObject({ left: '50%' });
	});

	it('has nothing to slide when no page is shared', () => {
		expect(spreadFrames(1, 3, [box(1, 0), box(2, 500)], [box(3, 0), box(4, 500)], 1000)).toBeNull();
	});
});
