import type { Texts } from '../types.ts';

/** Buddies for new members (#667): /patenschaften and the start page. */
export const buddies: Texts['buddies'] = {
	title: 'Buddies',
	lead: 'New members get someone who knows their way around: where do I sit, what do I wear, who has the key?',
	offer: {
		title: 'Happy to help',
		on: 'You’re in. The app tells you as soon as there is someone to look after.',
		off: 'You know your way around and would like to help new members through their first rehearsals? Put your name down here.',
		note: 'The new member then sees your name, your instrument and your email address. You can stop at any time.',
		join: 'I’m happy to help',
		leave: 'Stop helping',
		confirmLeave: 'Stop helping? Those you look after now will then have nobody.'
	},
	/** On the page and the start page: the person who looks after the reader. */
	yours: 'There for you',
	yoursText: (name: string) => `${name} helps you with everything that’s unclear at first. Just ask.`,
	write: 'Write an email',
	mailSubject: 'A question about the orchestra',
	helping: 'You look after',
	helpingText: 'Say hello at the next rehearsal and show them where everything is.',
	manage: 'Bring two together',
	newcomer: 'Who is new?',
	choosePerson: 'Please choose',
	buddy: 'Who helps?',
	best: 'The best match comes first: same orchestra, same part, few others so far.',
	busy: (n: number) => (n === 1 ? 'already helps one person' : `already helps ${n} people`),
	young: 'Has parents in the app: please tell them too who helps.',
	noOffers: 'Nobody has offered yet. Mention it at the next rehearsal.',
	pair: 'Bring together',
	paired: (newcomer: string, buddy: string) => `${buddy} now looks after ${newcomer}.`,
	running: 'Current buddies',
	none: 'There are none right now.',
	pairLine: (buddy: string, newcomer: string) => `${buddy} helps ${newcomer}`,
	ends: (day: string) => `ends by itself on ${day}`,
	end: 'End',
	confirmEnd: (newcomer: string) => `Should ${newcomer} no longer have a buddy?`,
	profileState: 'Help new members through their first rehearsals',
	choose: 'Please choose two different members.',
	gone: 'This person no longer helps. Please choose someone else.',
	failed: 'That couldn’t be saved. Please try again.',
	push: {
		newcomer: 'Someone is there for you',
		newcomerBody: (name: string) => `${name} helps you through your first rehearsals.`,
		buddy: 'You now look after someone',
		buddyBody: (name: string, instrument: string) => `${name}${instrument ? ` (${instrument})` : ''} is new. Say hello at the next rehearsal.`
	},
	/** In "Download my data" and the preview before a member is deleted. */
	data: 'Buddies',
	dataOffer: 'Happy to help',
	dataAs: 'You are',
	dataNew: 'new',
	dataBuddy: 'the one who helps',
	dataSince: 'Since'
};
