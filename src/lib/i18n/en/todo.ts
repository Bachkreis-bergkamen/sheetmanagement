import type { Texts } from '../types.ts';

/** Everything waiting for you, in one list (#185). */
export const todo: Texts['todo'] = {
	title: 'To do',
	lead: 'Everything waiting for you right now, in one place. Each row leads to where you deal with it.',
	empty: 'Nothing open. Nice!',
	/** Before a deadline: polls and rented music. */
	until: (date: string) => `by ${date}`,
	kinds: {
		report: 'Reports',
		request: 'Access requests',
		newcomer: 'Requests to join in',
		wish: 'Ideas for the app',
		loan: 'Rented music to return',
		instrument: 'Lent instruments',
		duty: 'Fill duties',
		website: 'Missing on the website',
		photo: 'Approve photos, recordings and stories',
		greeting: 'Greetings from the audience',
		attendance: 'Take attendance',
		poll: 'Date polls to answer',
		other: 'Also'
	} as Record<string, string>
};
