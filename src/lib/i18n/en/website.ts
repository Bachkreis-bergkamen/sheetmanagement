import type { Texts } from '../types.ts';

export const website: Texts['website'] = {
	title: 'Website',
	lead: 'The texts of our website, in German and English. What you save is there for everyone within a few minutes.',
	notConnected: 'The website hasn’t sent its texts yet. They appear here once it is connected and someone has opened it.',
	pages: 'Pages of the website',
	german: 'German',
	english: 'English',
	edit: 'Edit',
	editOf: (text: string) => `Edit: ${text}`,
	save: 'Save',
	cancel: 'Cancel',
	undo: 'Previous version',
	reset: 'Original text',
	saved: 'Saved. It will be on the website in a few minutes.',
	changedAt: (when: string) => `Changed ${when}`,
	changedCount: (n: number) => `${n} changed`,
	checkEnglish: 'Only the German text was changed last. Does the English one still fit?',
	checkGerman: 'Only the English text was changed last. Does the German one still fit?',
	problems: {
		gone: 'This text is no longer on the website. Please reload the page.',
		empty: 'Please fill in both languages.',
		tooLong: 'That’s too long (3000 characters per language at most).'
	}
};
