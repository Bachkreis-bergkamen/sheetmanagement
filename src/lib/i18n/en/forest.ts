import type { Texts } from '../types.ts';

/** The orchestra's forest (#665): the practice trees of all who take part, without names. */
export const forest: Texts['forest'] = {
	title: 'Orchestra forest',
	link: 'To the orchestra forest',
	lead: 'The practice trees of everyone who takes part grow together into a forest here.',
	private: 'No tree has a name on it, and nobody sees who takes part or how long anyone practises.',
	goalTitle: (concert: string) => `Together until “${concert}”`,
	goalDay: (day: string) => `Concert on ${day}`,
	done: (done: number, hours: number) => `${done} of ${hours} hours`,
	reached: 'Done it! Everything from here on is an encore.',
	goalHint: 'The goal is one hour per tree and week. It grows when someone joins.',
	picture: (trees: number) => `A forest of ${trees} practice trees`,
	trees: (n: number) => `${n} trees`,
	more: (n: number) => (n === 1 ? 'and one more that doesn’t fit in the picture' : `and ${n} more that don’t fit in the picture`),
	mine: 'Yours',
	few: 'Only a meadow so far. The forest shows from three trees on, so nobody can work out who practises how much.',
	plantTitle: 'Join in',
	plant: 'Plant my tree',
	plantHint: 'Your tree then stands in the forest without a name, grown as far as yours has. Your practice time since the run-up to the concert began counts towards the total.',
	plantTurnsOn: 'This turns your practice time on; the tree doesn’t grow without it.',
	planted: 'Your tree is in the forest.',
	notGrowing: 'Your practice time is off, so your tree is missing from the forest for now.',
	turnOn: 'Turn practice time on',
	remove: 'Take my tree out again',
	failed: 'That didn’t work. Please try again in a moment.',
	unavailable: 'The forest can’t be loaded right now. Please try again in a moment.'
};
