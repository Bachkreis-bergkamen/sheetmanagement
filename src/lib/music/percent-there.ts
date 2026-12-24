import type { VoiceCount } from './types.ts';

/** The share that is there, in whole percent; 100 and 0 only when all or none are. */
export function percentThere({ there, total }: VoiceCount): number {
	if (there === 0 || there === total) return there ? 100 : 0;
	return Math.min(99, Math.max(1, Math.round((there / total) * 100)));
}
