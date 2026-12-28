/** The practice list (#603): marked on "My parts", shown in the practice area. */
export const practiceList = {
	title: 'Your practice list',
	lead: 'Pieces you are still working on. Only you can see this.',
	/** The button at each piece, and while the piece is on the list; tapped again it's off. */
	add: 'Add to practice list',
	added: 'On your practice list',
	remove: 'Take off the practice list',
	/** In the head of a concert, linking to the list. */
	count: (n: number) => `${n} on your practice list`,
	pieces: (n: number) => (n === 1 ? '1 piece' : `${n} pieces`),
	done: 'Got it',
	donePiece: (piece: string) => `Got ${piece}, take it off the list`,
	noPart: 'To the piece’s page',
	failed: 'Your practice list couldn’t be saved. Please try again.',
	/** In "Download my data" and the preview before a member is deleted. */
	data: 'Practice list',
	dataPiece: 'Piece'
};
