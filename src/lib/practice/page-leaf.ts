import { spreadTurn } from './page-view.ts';
import { ASIDE, lying, pileFor } from './score-layout.ts';
import { across, type Box } from './sheet-boxes.ts';

/**
 * Turning a page in the practice viewer (PracticeScore): a copy of the page as it lay, with its
 * marks, is lifted away before the next page is shown, and moved by the Web Animations API once
 * it is. One page goes aside and under the loose pile of paper (see pileFor); on two pages
 * (#414), the page both spreads share slides across to its new place. Not while zoomed, nor for
 * those who'd rather have no motion.
 */

const EASE = 'cubic-bezier(0.33, 0, 0.25, 1)';

type Frames = { ghost: Keyframe[]; ghostTiming: KeyframeAnimationOptions; sheet: Keyframe[]; sheetTiming: KeyframeAnimationOptions };

/** One page turning from `from` to `to`: the copy of the old page, and the new sheet coming up. */
export function leafFrames(from: number, to: number, pages: number, scrolls: boolean): Frames {
	const stack = scrolls ? [] : pileFor(to, pages);
	const at = (number: number) => stack.find((under) => under.number === number);
	// Where the new page lay before: in the pile under the old one.
	const was = pileFor(from, pages).find((under) => under.number === to) ?? { number: to, behind: to < from, depth: 3 };
	const timing = { duration: 480, easing: EASE };
	if (to > from) {
		// On: the old page is pulled aside and slid under the pile, the next one straightens up.
		const rest = at(from);
		return {
			ghost: [
				{ transform: 'none', zIndex: 6, opacity: 1 },
				{ transform: ASIDE, zIndex: 6, opacity: 1, offset: 0.46 },
				{ transform: ASIDE, zIndex: 0, opacity: 1, offset: 0.5 },
				{ transform: rest ? lying(rest) : 'none', zIndex: 0, opacity: rest ? 1 : 0 }
			],
			ghostTiming: { ...timing, fill: 'forwards' as const },
			sheet: [{ transform: lying(was) }, { transform: 'none' }],
			sheetTiming: { ...timing, duration: 360, delay: 120, fill: 'backwards' as const }
		};
	}
	// Back: the sheet at the back is pulled out and laid on top; the old page settles under it.
	const settled = at(from);
	return {
		ghost: [{ transform: 'none' }, { transform: settled ? lying(settled) : 'none', opacity: settled ? 1 : 0 }],
		ghostTiming: { ...timing, fill: 'forwards' as const },
		sheet: [
			{ transform: lying(was), zIndex: 0 },
			{ transform: ASIDE, zIndex: 0, offset: 0.46 },
			{ transform: ASIDE, zIndex: 7, offset: 0.5 },
			{ transform: 'none', zIndex: 7 }
		],
		sheetTiming: timing
	};
}

/** Two pages turning by one: which page moves (the one both spreads share), from where to where. */
export function spreadFrames(from: number, to: number, before: Box[], after: Box[], sheetWidth: number) {
	const shared = Math.max(from, to);
	const moving = before.find((box) => box.number === shared);
	const going = before.find((box) => box.number !== shared);
	const landing = after.find((box) => box.number === shared);
	if (!moving || !going || !landing) return null;
	return {
		moving: shared,
		going: going.number,
		// Lifted a little as it travels, laid down flat where it lands.
		slide: [{ ...across(moving, sheetWidth), transform: 'none' }, { transform: 'translateY(-1.5%) rotate(-0.4deg)', offset: 0.45 }, { ...across(landing, sheetWidth), transform: 'none' }],
		// The page that goes darkens a touch as it's covered.
		cover: [{ filter: 'brightness(1)' }, { filter: 'brightness(0.92)' }],
		timing: { duration: 520, easing: EASE, fill: 'forwards' as const }
	};
}

/** The viewer as it is now, for the turn. */
export type LeafStage = {
	sheet: HTMLElement | undefined;
	slot: HTMLElement | undefined;
	pile: HTMLElement | undefined;
	size: { width: number; height: number } | null;
	boxes: Box[];
	zoomed: boolean;
	spread: boolean;
	scrolls: boolean;
	pages: number;
};

export class PageLeaf {
	#leaf: { ghost: HTMLElement; from: number; to: number } | null = null;
	/** Two pages: copies of both pages as they lay, each with its place on the sheet. */
	#spread: { ghosts: (Box & { element: HTMLElement })[]; from: number; to: number } | null = null;
	#running: Animation[] = [];
	readonly #stage: () => LeafStage;

	constructor(stage: () => LeafStage) {
		this.#stage = stage;
	}

	/** A copy of the page, or both pages, being turned away; called before the next page is shown. */
	lift(from: number, to: number) {
		this.#leaf = null;
		this.#spread = null;
		const { sheet, slot, size, boxes, zoomed, spread } = this.#stage();
		if (!sheet || !size || zoomed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const canvases = [...(slot?.querySelectorAll('canvas') ?? [])];
		if (!canvases.length || canvases.some((canvas) => !canvas.width)) return;
		if (!spread) this.#leaf = { ghost: pageCopy(sheet, canvases[0], { x: 0, width: size.width }, size), from, to };
		else if (spreadTurn(from, to) && canvases.length === boxes.length)
			this.#spread = { ghosts: boxes.map((box, i) => ({ element: pageCopy(sheet, canvases[i], box, size), ...box })), from, to };
	}

	/** The next page is shown: the lifted copy moves away. */
	turn() {
		const lifted = this.#leaf;
		this.#leaf = null;
		for (const running of this.#running) running.finish();
		this.#running = [];
		const { sheet, pile, pages, scrolls } = this.#stage();
		// A turn before this one may still be under way: its copies go now, not when its animation
		// reports it's done (which waits for the next frame, and never comes in a hidden tab).
		for (const old of pile?.querySelectorAll(':scope > .leaf') ?? []) old.remove();
		if (this.#spread) return this.#turnSpread();
		if (!lifted || !sheet || !pile) return;
		const { ghost, from, to } = lifted;
		pile.append(ghost);
		const frames = leafFrames(from, to, pages, scrolls);
		this.#running.push(ghost.animate(frames.ghost, frames.ghostTiming), sheet.animate(frames.sheet, frames.sheetTiming));
		this.#whenDone(() => ghost.remove());
	}

	#turnSpread() {
		const lifted = this.#spread;
		this.#spread = null;
		const { pile, boxes, size } = this.#stage();
		if (!lifted || !pile || !size) return;
		const frames = spreadFrames(lifted.from, lifted.to, lifted.ghosts, boxes, size.width);
		const moving = lifted.ghosts.find((ghost) => ghost.number === frames?.moving);
		const going = lifted.ghosts.find((ghost) => ghost.number === frames?.going);
		if (!frames || !moving || !going) return;
		pile.append(going.element, moving.element);
		going.element.style.zIndex = '6';
		moving.element.style.zIndex = '7';
		this.#running.push(moving.element.animate(frames.slide, frames.timing), going.element.animate(frames.cover, frames.timing));
		this.#whenDone(() => lifted.ghosts.forEach((ghost) => ghost.element.remove()));
	}

	#whenDone(done: () => void) {
		const [first] = this.#running;
		first.onfinish = done;
		first.oncancel = done;
	}
}

/**
 * A copy of a page as it lies on the sheet, with its marks: the sheet's drawing cut to the
 * page's box, stretched over the copy.
 */
function pageCopy(sheet: HTMLElement, canvas: HTMLCanvasElement, box: { x: number; width: number }, size: { width: number; height: number }) {
	const ghost = document.createElement('div');
	ghost.className = 'leaf';
	const copy = document.createElement('canvas');
	copy.width = canvas.width;
	copy.height = canvas.height;
	copy.getContext('2d')?.drawImage(canvas, 0, 0);
	ghost.append(copy);
	const marks = sheet.querySelector('svg.marks')?.cloneNode(true) as SVGSVGElement | undefined;
	if (marks) {
		for (const [name, value] of [['viewBox', `${box.x} 0 ${box.width} ${size.height}`], ['width', '100%'], ['height', '100%'], ['preserveAspectRatio', 'none']]) marks.setAttribute(name, value);
		ghost.append(marks);
	}
	Object.assign(ghost.style, { right: 'auto', ...across(box, size.width) });
	return ghost;
}
