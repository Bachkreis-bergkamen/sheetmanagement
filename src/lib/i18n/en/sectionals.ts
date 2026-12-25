import type { Texts } from '../types.ts';

export const sectionals: Texts['sectionals'] = {
	title: 'Suggest a sectional',
	lead: 'Find a date together: your suggestion only goes to your own section.',
	pollTitle: (section: string) => `Sectional ${section}`,
	section: 'With whom?',
	orchestra: 'In which orchestra?',
	others: (count: number) => (count === 0 ? 'Nobody else plays this here right now.' : count === 1 ? 'One person besides you is asked.' : `${count} people besides you are asked.`),
	datesHint: 'At least two dates, so everyone has something to choose from.',
	place: 'Where? (optional)',
	placeHint: 'e.g. music room or at your place',
	what: 'What do you want to practise? (optional)',
	whatHint: 'e.g. the fast part from bar 40',
	send: 'Suggest',
	noMessage: 'The app sends no message. The others see the suggestion on their start page, and you can pass it on yourself afterwards. Whoever plans the dates can see it too.',
	tell: 'The app hasn’t written to anyone. Best let the others know.',
	message: (title: string) => `${title}: when can you make it?`,
	notPlaying: 'Whoever plays in the orchestra right now can suggest a sectional.',
	noInstrument: 'For this the app needs to know what you play. Enter your instrument here:',
	errors: {
		section: 'Please choose whom you want to rehearse with.',
		alone: 'Nobody else plays this here right now.',
		past: 'Please only give dates from today on.',
		tooMany: (max: number) => `You already have ${max} open suggestions. Close one of them first.`
	}
};
