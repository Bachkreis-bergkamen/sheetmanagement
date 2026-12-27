import type { Texts } from '../types.ts';

export const detailReview: Texts['detailReview'] = {
	title: 'Check suggestions',
	lead: 'The app looks for what a piece is missing. You say whether it is right.',
	start: 'Check suggestions',
	progress: (n: number, all: number) => `Piece ${n} of ${all}`,
	looking: 'Looking for suggestions …',
	right: 'What is right?',
	original: "the original's length",
	recordings: 'Which recording fits?',
	noRecording: 'None of these',
	recordingLength: 'length of the recording',
	tryAgain: 'Try again',
	waiting: "Today's YouTube searches are used up. The app goes on looking for recordings tomorrow morning.",
	take: 'Take over and next',
	skip: 'Skip',
	byHand: 'Edit it myself',
	saved: 'Saved.',
	done: (n: number) => (n === 1 ? 'Done, 1 detail filled in.' : `Done, ${n} details filled in.`),
	nothingLeft: 'No more suggestions.',
	passed: (n: number) => (n === 1 ? 'Nothing was found for 1 piece.' : `Nothing was found for ${n} pieces.`),
	showSkipped: (n: number) => (n === 1 ? 'Show 1 skipped piece' : `Show ${n} skipped pieces`)
};
