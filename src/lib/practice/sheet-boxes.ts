import { onPage } from './marks.ts';

/**
 * Where each page lies on the practice viewer's sheet (PracticeScore), in the sheet's pixels:
 * one page, or two side by side (#414). Sizes and numbers only, no DOM: the viewer hands in
 * the sheet's rectangle on screen.
 */

type Size = { width: number; height: number };
export type Box = { number: number; x: number; width: number; height: number };
type Rect = { left: number; top: number; width: number; height: number };

/** The boxes for the pages on the sheet, each with its share of the sheet's width. */
export function boxesFor(onSheet: { number: number; share: number }[], size: Size | null): Box[] {
	if (!size) return [];
	let x = 0;
	return onSheet.map(({ number, share }) => {
		const box = { number, x, width: size.width * share, height: size.height };
		x += box.width;
		return box;
	});
}

/** Where a page lies across the sheet, as CSS. */
export function across(box: { x: number; width: number }, sheetWidth: number) {
	return { left: `${(box.x / sheetWidth) * 100}%`, width: `${(box.width / sheetWidth) * 100}%` };
}

/** Where a point on screen is, 0–1 across and down page `number`, kept on the page. */
export function pointOn(rect: Rect, at: { x: number; y: number }, boxes: Box[], sheetWidth: number | undefined, number: number): [number, number] {
	const x = (at.x - rect.left) / rect.width;
	const box = boxes.find((each) => each.number === number);
	const [from, share] = box && sheetWidth ? [box.x / sheetWidth, box.width / sheetWidth] : [0, 1];
	return [onPage((x - from) / share), onPage((at.y - rect.top) / rect.height)];
}

/** The page under a point on screen: on two pages the one it's over, past the last the last. */
export function pageUnder(rect: Rect, x: number, boxes: Box[], sheetWidth: number | undefined, fallback: number) {
	const along = ((x - rect.left) / rect.width) * (sheetWidth ?? 0);
	return boxes.find((box) => along < box.x + box.width)?.number ?? boxes[boxes.length - 1]?.number ?? fallback;
}

/** The marks' line width, by the width of one page, also on two. */
export function strokeWidthFor(boxes: Box[]) {
	return Math.max(1.5, (boxes[0]?.width ?? 600) * 0.0032);
}
