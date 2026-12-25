import type { Texts } from '../types.ts';

/** The audience's favourite piece (#668), on the concert's page and in "Zu erledigen". */
export const favourites: Texts['favourites'] = {
	title: 'Favourite of the evening',
	lead: (votes: number) => (votes === 1 ? 'One vote from the audience' : `${votes} votes from the audience`),
	votes: (n: number) => (n === 1 ? '1 vote' : `${n} votes`),
	greetings: 'Greetings from the audience',
	waiting: 'Waiting for you: so far only those who edit programmes see this.',
	show: 'Show everyone',
	remove: 'Delete',
	confirmRemove: 'Delete this greeting?',
	failed: 'That couldn’t be saved. Please try again.',
	todo: (n: number) => (n === 1 ? 'A greeting from the audience' : `${n} greetings from the audience`)
};
