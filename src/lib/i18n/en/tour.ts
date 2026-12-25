import type { Texts } from '../types.ts';

/**
 * The tour for new members, retaken from /profil. Each step says one thing in `body`; `how` holds
 * the hand-holding ("Tap …"), open in the full guide and behind "Explain more" in the short one.
 * Words in “…” are what the app itself says: change both together.
 */
export const tour: Texts['tour'] = {
	label: 'Tour of the app',
	welcome: (name: string) => (name ? `Welcome, ${name}!` : 'Welcome!'),
	/** The welcome's question: how someone rates themselves decides how much is explained. */
	ask: 'How would you like to get to know the app?',
	modes: {
		short: { title: 'Quick start', who: 'I find my way around apps quickly.', size: (n: number) => `${n} steps, about 1 minute` },
		full: { title: 'Full guide', who: 'I’d like to be shown everything at ease.', size: (n: number) => `${n} steps, about 4 minutes` }
	},
	skip: 'Skip',
	skipHint: 'You’ll find the tour on your profile any time.',
	skipHintOpen: 'You can stop at any time.',
	explain: 'Explain more',
	end: 'End the tour',
	back: 'Back',
	next: 'Next',
	finish: 'Done',
	step: (n: number, of: number) => `Step ${n} of ${of}`,
	setupOffer: {
		title: 'You know the essentials',
		body: 'Would you like to set the app up for yourself?',
		start: 'Set it up',
		later: 'Later'
	},
	steps: {
		textSize: { title: 'Is everything easy to read?', body: 'Choose the text size that suits you. It applies at once, everywhere in the app.' },
		home: { title: 'Your next date', body: 'This always shows what’s coming up next. One tap says whether you’re coming.' },
		parts: { title: 'My parts', body: 'Your parts for the next rehearsals and concerts, matching your instrument.' },
		calendar: { title: 'Calendar', body: 'Every rehearsal and concert. You answer later dates here too.' },
		pieces: { title: 'Library', body: 'All the orchestra’s pieces with parts and recordings.' },
		more: { title: 'More', body: 'Everything else is here, such as the library with every piece.' },
		instruments: { title: 'Your instrument', body: 'This is where you enter what you play. “My parts” follows it.' },
		view: { title: 'Display and text', body: 'Light or dark, larger or smaller: this is where you set it.' },
		notifications: { title: 'Reminders', body: 'Get reminders about rehearsals and dates you haven’t answered.' },
		install: { title: 'On your phone', body: 'Put the app on the home screen, and it opens with one tap.' },
		done: { title: 'All set!', body: 'Enjoy playing. You’ll find the tour here any time.' },
		doneOpen: { title: 'All set!', body: 'Enjoy playing. Light, dark and the text size are under “More”.' }
	},
	how: {
		home: ["Below the date you tap “I'm coming”, “Maybe” or “I can't”.", 'You can change your answer any time.', 'Tap the date to see its place, time and programme.'],
		parts: ['Tap the button with your part to open the music.', 'With “Save offline” you have it in the rehearsal hall without reception too.', 'Wrong instrument? Tap “Change” at the top.'],
		calendar: ['Tap “Calendar” in the bar.', 'Tap a date to open it and answer.', 'A dot on the date or “Not answered” means: we don’t know yet whether you’re coming.'],
		pieces: ['Tap the field and type the title or the composer.', 'Tap a piece to see its parts and recordings.', 'You’ll find the library under “More”.'],
		more: ['Tap “More”, and a list of all pages opens.', 'At the very bottom you choose light or dark and the text size.', 'Lost? “Overview” always takes you back to the start.'],
		instruments: ['Tap “About you” and choose your instrument.', 'Then tap “Save”.'],
		view: ['Tap “Display and text”.', 'At the top you choose light, dark or like your device, below it the text size.'],
		notifications: ['Tap “Notifications & calendar” and turn them on.', 'If your device asks, tap “Allow”.'],
		install: ['Tap this row once you’ve finished the tour.', 'A guide with pictures shows you every step for your device.']
	},
	retake: 'Take the tour again',
	retakeHint: 'As a quick start or as the full guide.'
};
