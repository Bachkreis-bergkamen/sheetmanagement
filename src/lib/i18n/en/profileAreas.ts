import type { Texts } from '../types.ts';

export const profileAreas: Texts['profileAreas'] = {
	/** The rows by what they are about, as headings. */
	groups: { orchestra: 'In the orchestra', app: 'Set up the app', practice: 'Practice and your year', account: 'Account' },
	sections: {
		about: 'About you',
		aboutLead: 'What you play and whether you are taking part right now. Your parts and the seating follow from this.',
		notify: 'Notifications & calendar',
		notifyLead: 'How you hear about rehearsals and concerts.',
		look: 'Display and text',
		lookLead: 'How the app looks on this device.',
		signIn: 'Sign-in & security',
		signInLead: 'How you sign in.'
	},
	states: {
		noInstrument: 'No instrument yet',
		devices: (count: number) => (count === 1 ? 'On 1 device' : `On ${count} devices`),
		byMail: 'By email',
		ownCalendar: 'In your own calendar',
		off: 'Off',
		photos: { yes: 'Allowed', no: 'Not allowed', open: 'Not answered yet' } as Record<string, string>,
		text: (size: string) => `${size} text`,
		year: 'Your concerts, rehearsals and pieces',
		data: 'See and download',
		password: 'With a password',
		noPassword: 'No password yet'
	}
};
