/** Memories people sent through the website ("Remember when?"), /fotos/geschichten. */
export const stories = {
	title: 'Stories from the website',
	lead: 'What former members and guests told on the page “History”. Only once you approve something does it appear there, at its year.',
	link: 'Stories from the website',
	waiting: (n: number) => (n === 1 ? '1 story is waiting for approval' : `${n} stories are waiting for approval`),
	open: 'To approve',
	shown: 'On the website',
	empty: 'Nothing is waiting for approval right now.',
	noneShown: 'No story is on the website yet.',
	sent: (day: string) => `sent on ${day}`,
	noName: 'no name given',
	hint: 'You can correct typos before you approve it. Check whether other people are named and whether the picture may go on the website.',
	consent: 'Confirmed when sending: the picture may go on the website, and the people in it agree.',
	photo: 'Picture with the story',
	year: 'Year',
	text: 'Story',
	name: 'Name (shown below it)',
	dropPhoto: 'Without the picture',
	approve: 'Approve',
	save: 'Save',
	remove: 'Delete',
	confirmRemove: 'Delete this story and its picture?',
	saved: 'Saved. It will be on the website in a few minutes.',
	removed: 'Deleted.',
	gone: 'This story no longer exists.',
	failed: 'That didn’t work just now. Please try again.',
	problems: {
		year: (from: number, to: number) => `Please enter a year between ${from} and ${to}.`,
		text: (min: number, max: number) => `Please write between ${min} and ${max} characters.`
	}
};
