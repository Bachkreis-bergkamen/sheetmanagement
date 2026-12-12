import { describe, expect, it, vi } from 'vitest';
import { keepUnder, middle, Pinch, spotOn, spread, wheelZoom } from './pinch.ts';

const fingers = (...points: [number, number][]) => points.map(([clientX, clientY]) => ({ clientX, clientY }));

describe('the pinch maths', () => {
	it('measures the fingers and the point between them', () => {
		const touches = fingers([0, 0], [30, 40]);
		expect(spread(touches)).toBe(50);
		expect(middle(touches)).toEqual({ x: 15, y: 20 });
	});

	it('finds a point on the page and keeps it under the fingers', () => {
		const rect = { left: 100, top: 0, width: 200, height: 400 };
		const spot = spotOn(rect, { x: 150, y: 100 });
		expect(spot).toEqual({ x: 0.25, y: 0.25 });
		// Twice the size, from the same corner: the spot moved by its own distance from the corner.
		expect(keepUnder({ left: 100, top: 0, width: 400, height: 800 }, spot, { x: 150, y: 100 })).toEqual({ x: 50, y: 100 });
	});

	it('zooms in on a wheel up and out on a wheel down', () => {
		expect(wheelZoom(1, -200)).toBeCloseTo(Math.E);
		expect(wheelZoom(2, 200)).toBeCloseTo(2 / Math.E);
	});
});

/** A stage that records its listeners, so the test can send it touches. */
function stage() {
	const listeners = new Map<string, EventListener>();
	const element = {
		addEventListener: (type: string, listener: EventListener) => listeners.set(type, listener),
		removeEventListener: (type: string) => listeners.delete(type)
	} as unknown as EventTarget;
	const send = (type: string, event: object) => listeners.get(type)?.({ preventDefault: vi.fn(), ...event } as unknown as Event);
	return { element, listeners, send };
}

describe('Pinch', () => {
	const sheet = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) } as Element;

	it('zooms by how far the fingers spread, keeping the spot between them', () => {
		const { element, send } = stage();
		const zoomTo = vi.fn();
		const started = vi.fn();
		const pinch = new Pinch();
		pinch.watch(element, { sheet: () => sheet, level: () => 1.5, zoomTo, started });
		send('touchstart', { touches: fingers([20, 50], [40, 50]) });
		expect(pinch.active).toBe(true);
		expect(started).toHaveBeenCalled();
		send('touchmove', { touches: fingers([10, 60], [50, 60]) });
		expect(zoomTo).toHaveBeenCalledWith(3, { x: 30, y: 60 }, { x: 0.3, y: 0.5 });
		send('touchend', { touches: fingers([10, 60]) });
		expect(pinch.active).toBe(false);
	});

	it('leaves one finger alone', () => {
		const { element, send } = stage();
		const zoomTo = vi.fn();
		const pinch = new Pinch();
		pinch.watch(element, { sheet: () => sheet, level: () => 1, zoomTo });
		send('touchstart', { touches: fingers([20, 50]) });
		send('touchmove', { touches: fingers([30, 50]) });
		expect(pinch.active).toBe(false);
		expect(zoomTo).not.toHaveBeenCalled();
	});

	it('zooms on ctrl + wheel at the pointer, not on a plain wheel', () => {
		const { element, send } = stage();
		const zoomTo = vi.fn();
		new Pinch().watch(element, { sheet: () => sheet, level: () => 1, zoomTo });
		send('wheel', { ctrlKey: false, deltaY: -100, clientX: 5, clientY: 6 });
		expect(zoomTo).not.toHaveBeenCalled();
		send('wheel', { ctrlKey: true, deltaY: -100, clientX: 5, clientY: 6 });
		expect(zoomTo).toHaveBeenCalledWith(Math.exp(0.5), { x: 5, y: 6 });
	});

	it('stops listening when asked', () => {
		const { element, listeners } = stage();
		const stop = new Pinch().watch(element, { sheet: () => sheet, level: () => 1, zoomTo: vi.fn() });
		expect(listeners.size).toBe(7);
		stop();
		expect(listeners.size).toBe(0);
	});
});
