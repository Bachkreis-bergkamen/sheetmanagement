import type { SaveState } from './page-marks.svelte.ts';

/** What the pen bar says about the member's marks (PracticeScore), most pressing first. */
export type PenStatus = 'pageFull' | 'saving' | 'failed' | 'queued' | 'nearlyFull' | 'saved' | 'sharedNote' | 'private';

/** How full a page may get before the pen bar warns, 0 to 1. */
export const NEARLY_FULL = 0.8;

export function penStatus({ refused, saving, fullness, shared }: { refused: boolean; saving: SaveState; fullness: number; shared: boolean }): PenStatus {
	if (refused) return 'pageFull';
	if (saving === 'saving' || saving === 'failed' || saving === 'queued') return saving;
	if (fullness > NEARLY_FULL) return 'nearlyFull';
	if (saving === 'saved') return 'saved';
	return shared ? 'sharedNote' : 'private';
}
