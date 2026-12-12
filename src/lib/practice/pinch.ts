/**
 * Zooming the practice viewer's page (PracticeScore) with two fingers, a trackpad pinch or
 * ctrl + wheel, not the browser's whole window; one finger still scrolls it. Touch events, not
 * pointer events: they can stop Safari's own pinch, which pointer events can't.
 */

type Point = { x: number; y: number };
type Rect = { left: number; top: number; width: number; height: number };
type Touches = ArrayLike<{ clientX: number; clientY: number }>;

/** How far apart two fingers are. */
export const spread = (touches: Touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

/** The point between two fingers. */
export const middle = (touches: Touches): Point => ({ x: (touches[0].clientX + touches[1].clientX) / 2, y: (touches[0].clientY + touches[1].clientY) / 2 });

/** Where a point on screen is on an element, 0–1 across and down. */
export const spotOn = (rect: Rect, at: Point): Point => ({ x: (at.x - rect.left) / rect.width, y: (at.y - rect.top) / rect.height });

/** How far to scroll so the spot of the zoomed page at `spot` lies under `at` again. */
export const keepUnder = (after: Rect, spot: Point, at: Point): Point => ({ x: after.left + spot.x * after.width - at.x, y: after.top + spot.y * after.height - at.y });

/** A trackpad pinch's step: the wheel's delta as a zoom factor. */
export const wheelZoom = (level: number, deltaY: number) => level * Math.exp(-deltaY / 200);

export type PinchHooks = {
	/** The page being zoomed. */
	sheet: () => Element | undefined;
	/** The zoom now. */
	level: () => number;
	/** Zooms so the page's `spot` (0–1) ends up under `at` on screen; by default the spot under it now. */
	zoomTo: (next: number, at?: Point, spot?: Point) => void;
	/** Two fingers came down: a line being drawn with one of them stops. */
	started?: () => void;
};

export class Pinch {
	#at: { distance: number; zoom: number; spot: Point } | null = null;

	/** Two fingers are on the page: they zoom, they don't draw. */
	get active() {
		return this.#at !== null;
	}

	/** Listens on the stage; returns the way to stop. */
	watch(element: EventTarget, hooks: PinchHooks) {
		const start = (event: TouchEvent) => {
			const sheet = hooks.sheet();
			if (event.touches.length !== 2 || !sheet) return;
			event.preventDefault();
			hooks.started?.();
			this.#at = { distance: spread(event.touches), zoom: hooks.level(), spot: spotOn(sheet.getBoundingClientRect(), middle(event.touches)) };
		};
		const move = (event: TouchEvent) => {
			const at = this.#at;
			if (!at || event.touches.length < 2) return;
			event.preventDefault();
			// The fingers moving together pan the page along: the spot follows their middle.
			hooks.zoomTo((at.zoom * spread(event.touches)) / at.distance, middle(event.touches), at.spot);
		};
		const end = (event: TouchEvent) => {
			if (event.touches.length < 2) this.#at = null;
		};
		// Safari's own page zoom on iPhones and iPads.
		const gesture = (event: Event) => event.preventDefault();
		// A trackpad pinch arrives as a wheel with ctrl held; so does ctrl + wheel on a mouse.
		const wheel = (event: WheelEvent) => {
			if (!event.ctrlKey) return;
			event.preventDefault();
			hooks.zoomTo(wheelZoom(hooks.level(), event.deltaY), { x: event.clientX, y: event.clientY });
		};
		const listeners: [string, (event: never) => void, AddEventListenerOptions?][] = [
			['touchstart', start, { passive: false }],
			['touchmove', move, { passive: false }],
			['touchend', end],
			['touchcancel', end],
			['gesturestart', gesture, { passive: false }],
			['gesturechange', gesture, { passive: false }],
			['wheel', wheel, { passive: false }]
		];
		for (const [type, listener, options] of listeners) element.addEventListener(type, listener as EventListener, options);
		return () => {
			for (const [type, listener] of listeners) element.removeEventListener(type, listener as EventListener);
		};
	}
}
