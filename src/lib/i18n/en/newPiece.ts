import type { Texts } from '../types.ts';

export const newPiece: Texts['newPiece'] = {
	title: 'New piece',
	lead: 'Type its name. The app looks up the work and fills in what it finds.',
	checkLead: 'Is everything right? You can still change it later.',
	which: 'Which piece is it?',
	whichHint: 'e.g. The Moldau',
	composerOptional: 'Composer, if you know',
	similar: 'Perhaps in the library already:',
	pick: 'Which one is it?',
	loadingWork: 'Getting the details …',
	nothing: 'No work of this name was found. Just enter the piece yourself.',
	offline: "The search can't be reached just now. You can enter the piece yourself.",
	noneOfThem: "None of these, I'll enter it myself",
	byHand: (title: string) => `Enter “${title}” myself`,
	untitled: 'Untitled',
	from: (source: string) => `Suggestion, ${source}`,
	originalLength: (length: string, source: string) => `Original about ${length} (${source})`,
	saveWithMusic: 'Create and upload music',
	saveOnly: 'Create without music',
	save: 'Create',
	back: 'Back to the search',
	musicHint: 'A folder with the right name is created in the music archive for the sheet music.'
};
