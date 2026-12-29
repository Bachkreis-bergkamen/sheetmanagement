import type { Texts } from '../types.ts';

export const titlePages: Texts['titlePages'] = {
	title: 'Details from the notes',
	lead: 'Composer and arranger are usually printed on the first page. An assistant reads them there.',
	notSetUp: 'For this the app needs the photo storage.',
	prepareTitle: '1. Prepare for the assistant',
	prepareLead: (n: number) => (n === 1 ? '1 piece still needs its picture of the title page.' : `${n} pieces still need their picture of the title page.`),
	prepareHint: 'Keep this page open and visible until it is done.',
	prepare: 'Prepare the title pages',
	preparing: (n: number, all: number, title: string) => `Piece ${n} of ${all}: ${title}`,
	stop: 'Stop',
	notPrepared: (titles: string) => `Didn't work: ${titles}`,
	askTitle: '2. Ask the assistant',
	waiting: (n: number) => (n === 1 ? '1 piece is waiting to be read.' : `${n} pieces are waiting to be read.`),
	askLead: 'A connected assistant such as Claude reads the title pages and only fills empty fields.',
	reload: 'Reload',
	remarksTitle: 'The notes say something else',
	remarksLead: 'The assistant changed nothing here. Have a look, and correct the details if the notes are right.',
	picture: (title: string) => `The title pages of “${title}”`,
	edit: 'Edit the details',
	done: 'Done',
	nothing: 'There is nothing to read right now.'
};
