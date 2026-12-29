import type { Texts } from '../types.ts';

/** A member's own scores, on their device only (/ueben/eigene). */
export const ownScores: Texts['ownScores'] = {
	title: 'Your own music',
	teaser: 'Practise what you like: from IMSLP or as a PDF.',
	lead: 'Working on a piece of your own? Bring it into the app, with pen, metronome and tuner.',
	back: 'Your own music',
	add: 'Add a PDF or photos',
	onlyHere: 'This music is on this device only, also without a connection. Nobody else sees it, and there is no copy: delete the app or the browser data and it is gone.',
	list: 'Your own music',
	total: (count, size) => `${count === 1 ? '1 piece' : `${count} pieces`}, ${size} on this device`,
	megabytes: (amount) => `${amount} MB`,
	edit: (title) => `Edit “${title}”`,
	gone: 'This music isn’t on this device.',
	noStorage: 'Your browser can’t keep music here. It doesn’t work in a private window.',
	form: {
		add: 'Add music',
		edit: 'Edit music',
		title: 'Title',
		composer: 'Composer',
		part: 'Part',
		partHint: 'e.g. cello or piano reduction',
		save: 'Save',
		saving: 'Saving …',
		cancel: 'Cancel',
		sortPages: 'Sort pages',
		pages: 'Pages in their order',
		pagesLoading: 'Loading the pages …',
		pagesFailed: 'The pages can’t be shown.',
		onePage: 'This music has only one page.',
		remove: 'Delete from this device',
		confirmRemove: (title) => `Delete “${title}” with all its marks from this device? This can’t be undone.`
	},
	problems: {
		notPdf: 'This isn’t a PDF. Download the file from IMSLP again and wait until it has finished.',
		badPhoto: 'The photos couldn’t be made into a PDF.',
		noRoom: 'Not saved. The device may be out of space.',
		order: 'The pages of this file can’t be put in another order.',
		failed: 'That didn’t work. Please try again.'
	},
	search: {
		title: 'Search IMSLP',
		lead: 'IMSLP is a free library of music whose copyright has run out.',
		label: 'Piece and composer',
		placeholder: 'e.g. Dvořák cello concerto',
		button: 'Search',
		searching: 'Searching …',
		results: 'Works found',
		none: 'IMSLP has nothing for this. Try the composer and one word of the title.',
		offline: 'Searching needs a connection.',
		tooMany: 'Too many searches at once. Wait a moment and try again.',
		there: 'Search on IMSLP itself',
		steps: 'How to get it into the app',
		stepOpen: 'Open the work’s page. Single parts are under “Parts” there.',
		open: 'Open the page on IMSLP',
		stepLoad: 'Download the PDF there. IMSLP sometimes makes you wait a few seconds.',
		stepAdd: 'Come back here and add the file.',
		choose: 'Choose the downloaded file',
		licence: 'In Germany a work is free once its composer has been dead for more than 70 years. IMSLP shows for each edition where it is free.'
	}
};
