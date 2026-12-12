import type { Dock } from './score-layout.ts';

/** A phone's screen, as the viewer's CSS has it (PracticeScore, max-width: 560px). */
export const PHONE = '(max-width: 560px)';

/** What the viewer says about its tools now. */
export type SheetState = {
	phone: boolean;
	full: boolean;
	/** A tool's panel is open. */
	open: boolean;
	/** Where dockFor put the panel. */
	place: Dock['place'];
	/** The player moved the panel themselves (ToolSpots). */
	moved: boolean;
};

/**
 * The tools come up from the bottom of a phone's screen: on a phone, outside full screen,
 * where dockFor finds no room beside or below the page, and the panel isn't where the
 * player put it.
 */
export function toolsSheet({ phone, full, open, place, moved }: SheetState): boolean {
	return phone && !full && open && place === 'above' && !moved;
}

/**
 * The practice viewer on a phone (PracticeScore): the page as tall as the screen below where
 * it starts, so all of it is in view at once, and moved up to just above the tools when they
 * come up from the bottom: the music and the metronome's Start in view together.
 */
export class PhoneLayout {
	phone = $state(false);
	/** Where the page starts, from the top of the document. */
	stageTop = $state(0);

	/** Follows the screen's width; call it from an effect and return what it returns. */
	watch(): () => void {
		const query = matchMedia(PHONE);
		const follow = () => (this.phone = query.matches);
		follow();
		query.addEventListener('change', follow);
		return () => query.removeEventListener('change', follow);
	}

	/**
	 * Measures where the stage starts, now, once the fonts are in, and whenever what stands
	 * above it changes size (a paused clock taking a row of its own); call it from an effect.
	 */
	measure(stage: HTMLElement, around: HTMLElement | null): () => void {
		const measure = () => (this.stageTop = Math.round(stage.getBoundingClientRect().top + scrollY));
		const frame = requestAnimationFrame(measure);
		void document.fonts?.ready.then(measure);
		const above = new ResizeObserver(measure);
		if (around) above.observe(around);
		return () => {
			cancelAnimationFrame(frame);
			above.disconnect();
		};
	}

	/** Scrolls the stage to the top of the screen, gently unless motion is reduced; call it from an effect. */
	bringUp(stage: HTMLElement): () => void {
		const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
		const frame = requestAnimationFrame(() => stage.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' }));
		return () => cancelAnimationFrame(frame);
	}
}
