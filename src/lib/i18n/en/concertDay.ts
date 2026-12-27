import type { Texts } from '../types.ts';

/** The start page on the day of a concert. */
export const concertDay: Texts['concertDay'] = {
	today: 'Concert today',
	areYouIn: 'Are you coming today?',
	until: { duty: (name: string) => `Until ${name}`, rehearsal: (name: string) => `Until ${name}`, arrive: () => 'Until you need to be there', start: () => 'Until the first note', end: () => 'Until the final applause' },
	stations: { arrive: 'Be there', start: 'Concert starts', end: 'End' },
	playing: 'You are playing right now. Break a leg!',
	over: 'You did it. Bravo!',
	left: (minutes: number) => {
		const hours = Math.floor(minutes / 60);
		return [hours ? `${hours} hr` : '', minutes % 60 || !hours ? `${minutes % 60} min` : ''].filter(Boolean).join(' ');
	},
	plan: 'The day',
	next: 'up next',
	done: 'done',
	pack: 'All packed?',
	packed: 'You have everything.',
	music: 'Your music',
	wear: 'What to wear',
	note: 'Also',
	route: 'Directions',
	details: 'All about the concert'
};
