/** The practice list (#603): marked on "Meine Noten", shown in the Übebereich. */
export const practiceList = {
	title: 'Deine Übeliste',
	lead: 'Stücke, an denen du noch arbeitest. Das siehst nur du.',
	/** The button at each piece, and while the piece is on the list; tapped again it's off. */
	add: 'Auf die Übeliste',
	/** Beside the part on a phone; screen readers get the whole sentence. */
	short: 'Übeliste',
	added: 'Auf der Übeliste',
	remove: 'Von der Übeliste nehmen',
	/** In the head of a concert, linking to the list. */
	count: (n: number) => `${n} auf deiner Übeliste`,
	done: 'Sitzt',
	donePiece: (piece: string) => `${piece} sitzt, von der Liste nehmen`,
	noPart: 'Zur Seite des Stücks',
	failed: 'Die Übeliste konnte nicht gespeichert werden. Bitte versuch es noch einmal.',
	/** In "Meine Daten herunterladen" and the preview before a member is deleted. */
	data: 'Übeliste',
	dataPiece: 'Stück'
};
