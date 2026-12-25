/** Links for people helping out at one concert (#620): on its seating plan, and the page the link opens. */
export const standIns = {
	title: 'Links for stand-ins',
	lead: 'With the link, the person sees this concert, its rehearsals, the programme and only their own parts, without signing in. It ends with the day of the concert; the day after, the name is deleted here.',
	/** While nobody has been put down by hand. */
	none: 'Add the stand-in above, then you can create a link here.',
	create: 'Create link',
	copy: 'Copy',
	copied: 'Copied',
	send: 'Send by email',
	block: 'Block link',
	confirmBlock: (name: string) => `Block ${name}’s link? It stops working at once.`,
	gone: 'This person is no longer on the plan.',
	mailSubject: (concert: string) => `${concert}: everything you need`,
	mailBody: (name: string, concert: string, url: string) => `Hello ${name},\n\nthank you for helping out at “${concert}”! This link has the dates, the place, the programme and your parts:\n\n${url}\n\nThe link is only for you, please don’t pass it on.\n\nBest wishes`,
	/** The page itself. */
	hello: (name: string) => `Hello ${name}, good to have you with us!`,
	youPlay: (part: string) => `You play ${part}.`,
	concert: 'The concert',
	rehearsals: 'Rehearsals',
	pieces: 'We rehearse',
	program: 'Programme and your parts',
	noProgram: 'The programme isn’t settled yet. Please look again later.',
	noPart: 'There is no part for you here.',
	privacy: 'The link is only for you and ends with the day of the concert. Your name is deleted afterwards.',
	ended: 'This link no longer works. Please ask the person who sent it to you.',
	endedTitle: 'Link expired'
} as const;
