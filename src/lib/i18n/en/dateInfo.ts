import type { Texts } from '../types.ts';

export const dateInfo: Texts['dateInfo'] = {
	title: 'Good to know',
	arrive: 'Be there',
	by: (time: string) => `by ${time}`,
	wear: 'What to wear',
	bring: 'What to bring',
	note: 'Also',
	add: 'Add arrival time, clothes and what to bring',
	change: 'Change',
	lead: "Seen by everyone invited to the date, and by parents. The afternoon before a concert, the app sends it to everyone who said yes. It doesn't appear on the website.",
	arriveField: 'Be there by',
	meetField: 'Meeting point',
	meetHint: 'e.g. stage door, courtyard side',
	wearHint: 'e.g. all black, closed shoes',
	bringHint: 'e.g. music stand, pencil, something to drink',
	noteHint: 'e.g. ends around 9 pm, then we pack up together',
	save: 'Save',
	saved: 'Saved.',
	badTime: 'Please enter a time like 16:15.',
	failed: "This couldn't be saved just now. Please try again."
};
