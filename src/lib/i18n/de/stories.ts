/** Memories people sent through the website ("Weißt du noch?"), /fotos/geschichten. */
export const stories = {
	title: 'Geschichten von der Website',
	lead: 'Was Ehemalige und Gäste auf der Seite „Geschichte“ erzählt haben. Erst wenn du etwas freigibst, steht es dort beim passenden Jahr.',
	link: 'Geschichten von der Website',
	waiting: (n: number) => (n === 1 ? '1 Geschichte wartet auf Freigabe' : `${n} Geschichten warten auf Freigabe`),
	open: 'Zur Freigabe',
	shown: 'Auf der Website',
	empty: 'Gerade wartet nichts auf Freigabe.',
	noneShown: 'Noch steht keine Geschichte auf der Website.',
	sent: (day: string) => `geschickt am ${day}`,
	noName: 'ohne Namen',
	hint: 'Tippfehler kannst du vor der Freigabe verbessern. Schau, ob andere Menschen mit Namen vorkommen und ob das Bild auf die Website darf.',
	consent: 'Bestätigt beim Schicken: Das Bild darf auf die Website, und die Menschen darauf sind einverstanden.',
	photo: 'Bild zur Geschichte',
	year: 'Jahr',
	text: 'Geschichte',
	name: 'Name (steht darunter)',
	dropPhoto: 'Ohne das Bild',
	approve: 'Freigeben',
	save: 'Speichern',
	remove: 'Löschen',
	confirmRemove: 'Diese Geschichte mit ihrem Bild löschen?',
	saved: 'Gespeichert. In wenigen Minuten steht es auf der Website.',
	removed: 'Gelöscht.',
	gone: 'Diese Geschichte gibt es nicht mehr.',
	failed: 'Das hat gerade nicht geklappt. Bitte versuch es noch einmal.',
	problems: {
		year: (from: number, to: number) => `Bitte ein Jahr zwischen ${from} und ${to} angeben.`,
		text: (min: number, max: number) => `Bitte zwischen ${min} und ${max} Zeichen schreiben.`
	}
};
