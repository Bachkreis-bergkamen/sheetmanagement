/** Inviting friends and family to a concert, with a picture and a text (#608). */
export const concertInvite = {
	/** The button on the concert's page, and the window it opens. */
	title: 'Freunde und Familie einladen',
	lead: 'Ein Bild und ein Text zum Weiterschicken, zum Beispiel per WhatsApp oder in den Status.',
	picture: (concert: string) => `Einladung: ${concert}`,
	format: 'Format',
	formats: { post: 'Nachricht', story: 'Status' },
	colour: 'Farbe',
	colours: { colour: 'Farbig', black: 'Schwarz' },
	text: 'Dein Text dazu',
	textHint: 'Ändere ihn, wie du magst.',
	share: 'Teilen',
	save: 'Bild speichern',
	copy: 'Text kopieren',
	close: 'Schließen',
	failed: 'Das Bild ließ sich auf diesem Gerät nicht zeichnen. Den Text kannst du trotzdem verschicken.',
	/** The ready text: first line, and above the pieces. */
	greeting: 'Kommst du zu unserem Konzert?',
	weplay: 'Wir spielen:',
	/** On the picture, when the pieces are too many to name. */
	musicBy: (names: string[], more: boolean) => `Musik von ${names.join(', ')}${more ? ' und anderen' : ''}`
};
