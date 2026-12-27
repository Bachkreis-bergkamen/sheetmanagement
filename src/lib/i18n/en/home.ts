import type { Texts } from '../types.ts';

export const home: Texts['home'] = {
	title: (orchestra: string) => `${orchestra} music library`,
	hello: (name: string) => `Hello ${name}`,
	upNext: 'Up next',
	allDates: 'All dates',
	nextConcertEmpty: 'Once the calendar is connected, the next concert and its programme show here.',
	noNextConcert: 'There is no concert in the calendar right now.',
	program: 'Programme',
	pieces: (n: number) => (n === 1 ? '1 piece' : `${n} pieces`),
	morePieces: (n: number) => `+ ${n} more`,
	areYouIn: (day: string) => `Are you coming on ${day}?`,
	newInArchive: 'New in the library',
	newForYou: (parts: string) => `For you: ${parts}`,
	/** Everything besides the dates, as one list (StartNews.svelte). */
	news: {
		title: 'Also',
		more: (n: number) => `Show ${n} more`
	},
	/** For two weeks after a concert or trip, for those who were there (#617). */
	recall: {
		title: 'How was it?',
		lead: 'Add photos or a few words',
		dismiss: 'Don’t ask again'
	},
	/** A past concert on today's date (#619): "20 years ago today". */
	onThisDay: (years: number) => (years === 1 ? 'A year ago today' : `${years} years ago today`),
	later: 'After that',
	answerNow: 'Answer now',
	/** In the greeting: the next concert, "Autumn concert in 25 days" (#221). */
	countdown: (concert: string, when: string) => `${concert} ${when}`,
	todo: {
		title: 'Waiting for you',
		/** All open work as one row after its count ("6 things are waiting for you"); it opens to the list (#220). */
		summary: (n: number) => (n === 1 ? 'thing is waiting for you' : 'things are waiting for you'),
		reports: (n: number) => (n === 1 ? 'open report' : 'open reports'),
		wishes: (n: number) => (n === 1 ? 'open wish' : 'open wishes'),
		requests: (n: number) => (n === 1 ? 'access request' : 'access requests'),
		loans: (n: number) => (n === 1 ? 'return due' : 'returns due'),
		attendance: (n: number) => (n === 1 ? 'rehearsal without attendance' : 'rehearsals without attendance'),
		polls: (n: number) => (n === 1 ? 'date poll' : 'date polls'),
		scans: (n: number) => (n === 1 ? 'part to scan' : 'parts to scan')
	}
};
