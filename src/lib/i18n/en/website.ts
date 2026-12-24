import type { Texts } from '../types.ts';

export const website: Texts['website'] = {
	title: 'Website',
	lead: 'The texts and photos of our website. What you save is there for everyone within a few minutes.',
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
	texts: 'Texts',
	photos: 'Photos',
	photo: {
		own: 'This place has the picture the website was built with.',
		choose: 'Choose a photo',
		chooseFor: (place: string) => `Choose a photo: ${place}`,
		none: 'There is no photo for it yet. Upload one under “Photos & impressions” and approve it for the website there.',
		toAlbum: 'To the photos',
		which: 'Which photo?',
		describeGerman: 'What does it show? (German)',
		describeEnglish: 'What does it show? (English)',
		describeHint: 'For people who can’t see the photo.',
		focus: 'What should stay in view when it is cropped?',
		focuses: { center: 'The middle', top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' },
		clear: 'Original picture',
		credit: (name: string) => `Photo: ${name}`
	},
	problems: {
		photoGone: 'Please choose a photo that is approved for the website.',
		description: 'Please describe briefly in both languages what it shows (200 characters at most).',
		gone: 'This text is no longer on the website. Please reload the page.',
		empty: 'Please fill in both languages.',
		tooLong: 'That’s too long (3000 characters per language at most).'
	}
};
