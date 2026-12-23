import type ConcertMode from '#lib/components/ConcertMode.svelte';

/** How long a browser without requestIdleCallback (Safari) waits before loading ahead. */
const IDLE_FALLBACK_MS = 1500;

/**
 * The concert mode with its score viewer, loaded when it's opened rather than with the page
 * (#547): most visits never start it. Pages with a button for it load it ahead once they are
 * idle, so the tap opens it at once and may still go full screen, which browsers only allow
 * right after a tap. Offline it comes from the service worker, which keeps all of the app's files.
 */
class ConcertModeLoader {
	/** Null until it's loaded. */
	view = $state.raw<typeof ConcertMode | null>(null);

	/** Whether it's there to open; false when it couldn't be fetched. The next call tries again. */
	load = async (): Promise<boolean> => {
		try {
			this.view ??= (await import('#lib/components/ConcertMode.svelte')).default;
			return true;
		} catch (error) {
			console.error('Loading the concert mode failed:', error);
			return false;
		}
	};

	/** Loads it once the page has nothing better to do; returns how to call that off. */
	whenIdle = (): (() => void) => {
		if (this.view) return () => {};
		if ('requestIdleCallback' in window) {
			const id = requestIdleCallback(() => void this.load());
			return () => cancelIdleCallback(id);
		}
		const timer = setTimeout(() => void this.load(), IDLE_FALLBACK_MS);
		return () => clearTimeout(timer);
	};
}

export const concertMode = new ConcertModeLoader();
