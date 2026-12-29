import type { Texts } from '../types.ts';

export const pageOrder: Texts['pageOrder'] = {
	hint: 'Wrong order? Tap a page, then the place it should go to.',
	picked: (n) => `Page ${n} chosen. Tap the place it should go to.`,
	moved: (from, to) => `Page ${from} is now page ${to}.`,
	move: (name) => `Move ${name}`,
	putHere: (n) => `Put at place ${n}`,
	earlier: 'Move forward',
	later: 'Move back',
	done: 'Done'
};
