import type { Texts } from '../types.ts';

/** "For the next rehearsal" on top of the practice area. */
export const prepare: Texts['prepare'] = {
	title: (day: string) => `For the rehearsal on ${day}`,
	planned: (when: string) => `To be rehearsed ${when}:`,
	whole: (when: string) => `No rehearsal plan yet, so here is the whole programme. The rehearsal is ${when}.`,
	practise: 'From the last rehearsal',
	listed: 'on your practice list',
	noPart: 'To the piece’s page',
	more: (n: number) => `${n} more in “My parts”`
};
