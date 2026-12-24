import type { Texts } from '../types.ts';

export const archive: Texts['archive'] = {
	addPiece: 'Enter a piece without music',
	addPieceLead: 'For pieces played without music in the library.',
	addWithMusic: 'Add a piece with music',
	addWithMusicLead: 'Enters the piece and creates its folder in the music archive, named by the convention. Then upload the PDFs straight away.',
	addWithMusicSave: 'Create and upload music',
	orchestra: 'Orchestra',
	pieceTitle: 'Title',
	composer: 'Composer',
	catalogue: 'Catalogue no.',
	add: 'Enter',
	failed: "That couldn't be saved just now. Please try again.",
	problems: {
		'title-missing': 'Please give a name.',
		'title-taken': 'This title exists already. Programmes find pieces by title, so it must be unique.',
		'day-taken': 'There already is a concert of this name on this day. The same name on another day is fine.',
		'bad-date': "The date can't be read. Possible are 21.12.1957, 12.1957 or 1957."
	},
	editConcert: 'Edit archive entry',
	editConcertLead: 'Name, day, place and orchestra. Programme, notes and wishes stay with this concert.',
	concertTitle: 'Occasion',
	date: 'Date',
	dateHint: 'DD.MM.YYYY, only the month (12.1957) or the year (1957)',
	location: 'Place',
	save: 'Save',
	saved: 'Saved.',
	remove: {
		title: 'Delete concert',
		goes: 'This is deleted:',
		entry: 'the archive entry with name, date and place',
		program: (n: number) => (n === 1 ? 'the programme with one piece' : `the programme with ${n} pieces`),
		notes: (n: number) => (n === 1 ? 'one rehearsal note that holds only for this concert' : `${n} rehearsal notes that hold only for this concert`),
		assignments: (n: number) => (n === 1 ? 'one part assignment for this concert' : `${n} part assignments for this concert`),
		chronicle: 'the concert in the history, season report and statistics, also under "Played at" on its pieces',
		website: 'the concert on the website',
		stays: 'This stays:',
		pieces: 'all pieces and their sheet music',
		shared: (titles: string) => `the programme of ${titles}`,
		album: 'photos, recordings and comments, as an album of their own under "Photos & impressions"',
		warning: "This can't be undone.",
		confirm: 'Delete for good',
		done: 'The concert is deleted.',
		inCalendar: "This concert is still in the Google Calendar, or the calendar can't be reached just now. Only concerts that aren't in the calendar can be deleted.",
		failed: "The concert couldn't be deleted just now. Please try again."
	}
};
