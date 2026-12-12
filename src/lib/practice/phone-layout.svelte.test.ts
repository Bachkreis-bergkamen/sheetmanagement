import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHONE, PhoneLayout, toolsSheet, type SheetState } from './phone-layout.svelte.ts';

/** A matchMedia whose answers the test sets, with the change listeners it was given. */
function media(matches: Record<string, boolean>) {
	const listeners = new Map<string, Set<() => void>>();
	const matchMedia = vi.fn((query: string) => ({
		get matches() {
			return matches[query] ?? false;
		},
		addEventListener: (_: 'change', listener: () => void) => {
			if (!listeners.has(query)) listeners.set(query, new Set());
			listeners.get(query)!.add(listener);
		},
		removeEventListener: (_: 'change', listener: () => void) => listeners.get(query)?.delete(listener)
	}));
	vi.stubGlobal('matchMedia', matchMedia);
	return {
		set(query: string, value: boolean) {
			matches[query] = value;
			for (const listener of listeners.get(query) ?? []) listener();
		},
		listening: (query: string) => listeners.get(query)?.size ?? 0
	};
}

/** Animation frames run when the test says. */
function frames() {
	const waiting = new Map<number, FrameRequestCallback>();
	let next = 1;
	vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => (waiting.set(next, callback), next++));
	vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id));
	return {
		run() {
			const now = [...waiting.values()];
			waiting.clear();
			for (const callback of now) callback(0);
		},
		get count() {
			return waiting.size;
		}
	};
}

afterEach(() => vi.unstubAllGlobals());

describe('toolsSheet', () => {
	const sheet: SheetState = { phone: true, full: false, open: true, place: 'above', moved: false };

	it('brings the tools up from the bottom on a phone, with no room beside or below the page', () => {
		expect(toolsSheet(sheet)).toBe(true);
	});

	it('leaves them where they are anywhere else', () => {
		expect(toolsSheet({ ...sheet, phone: false })).toBe(false);
		expect(toolsSheet({ ...sheet, full: true })).toBe(false);
		expect(toolsSheet({ ...sheet, open: false })).toBe(false);
		expect(toolsSheet({ ...sheet, place: 'side' })).toBe(false);
		expect(toolsSheet({ ...sheet, place: 'below' })).toBe(false);
		expect(toolsSheet({ ...sheet, moved: true })).toBe(false);
	});
});

describe('PhoneLayout', () => {
	it('follows the screen across the phone width, and stops listening when done', () => {
		const screen = media({ [PHONE]: true });
		const layout = new PhoneLayout();
		const stop = layout.watch();
		expect(layout.phone).toBe(true);
		screen.set(PHONE, false);
		expect(layout.phone).toBe(false);
		stop();
		expect(screen.listening(PHONE)).toBe(0);
		screen.set(PHONE, true);
		expect(layout.phone).toBe(false);
	});

	describe('measure', () => {
		let observed: Element[];
		let resized: () => void;
		let disconnected: boolean;
		let fontsReady: () => void;
		let top: number;
		const stage = { getBoundingClientRect: () => ({ top }) } as HTMLElement;
		const around = {} as HTMLElement;

		beforeEach(() => {
			observed = [];
			disconnected = false;
			top = 120.4;
			vi.stubGlobal('scrollY', 30);
			vi.stubGlobal(
				'ResizeObserver',
				class {
					constructor(callback: () => void) {
						resized = callback;
					}
					observe(element: Element) {
						observed.push(element);
					}
					disconnect() {
						disconnected = true;
					}
				}
			);
			vi.stubGlobal('document', { fonts: { ready: new Promise<void>((resolve) => (fontsReady = resolve)) } });
		});

		it('takes where the page starts in the document on the next frame, rounded', () => {
			const frame = frames();
			const layout = new PhoneLayout();
			layout.measure(stage, around);
			expect(layout.stageTop).toBe(0);
			frame.run();
			expect(layout.stageTop).toBe(150);
		});

		it('measures again when the fonts are in and when what is above changes size', async () => {
			frames();
			const layout = new PhoneLayout();
			layout.measure(stage, around);
			expect(observed).toEqual([around]);
			top = 200;
			fontsReady();
			await Promise.resolve();
			expect(layout.stageTop).toBe(230);
			top = 90;
			resized();
			expect(layout.stageTop).toBe(120);
		});

		it('lets go of the frame and the observer when done', () => {
			const frame = frames();
			const layout = new PhoneLayout();
			const stop = layout.measure(stage, null);
			expect(observed).toEqual([]);
			stop();
			expect(frame.count).toBe(0);
			expect(disconnected).toBe(true);
		});
	});

	describe('bringUp', () => {
		it('scrolls the page to the top of the screen on the next frame, gently', () => {
			media({});
			const frame = frames();
			const scrollIntoView = vi.fn();
			new PhoneLayout().bringUp({ scrollIntoView } as unknown as HTMLElement);
			expect(scrollIntoView).not.toHaveBeenCalled();
			frame.run();
			expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
		});

		it('jumps where motion is reduced', () => {
			media({ '(prefers-reduced-motion: reduce)': true });
			const frame = frames();
			const scrollIntoView = vi.fn();
			new PhoneLayout().bringUp({ scrollIntoView } as unknown as HTMLElement);
			frame.run();
			expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });
		});

		it('does not scroll once the tools went down again before the frame', () => {
			media({});
			const frame = frames();
			const scrollIntoView = vi.fn();
			const stop = new PhoneLayout().bringUp({ scrollIntoView } as unknown as HTMLElement);
			stop();
			frame.run();
			expect(scrollIntoView).not.toHaveBeenCalled();
		});
	});
});
