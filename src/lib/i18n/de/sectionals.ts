/** Sectionals that members arrange with their own section (#622), as a date poll. */
export const sectionals = {
	title: 'Stimmprobe vorschlagen',
	lead: 'Findet zusammen einen Termin: Dein Vorschlag geht nur an deine eigene Stimme.',
	pollTitle: (section: string) => `Stimmprobe ${section}`,
	section: 'Mit wem?',
	orchestra: 'In welchem Orchester?',
	others: (count: number) => (count === 0 ? 'Außer dir spielt das hier gerade niemand.' : count === 1 ? 'Gefragt wird eine Person außer dir.' : `Gefragt werden ${count} Personen außer dir.`),
	datesHint: 'Mindestens zwei Termine, damit alle etwas zum Auswählen haben.',
	place: 'Wo? (optional)',
	placeHint: 'z. B. Musikraum oder bei dir zu Hause',
	what: 'Was wollt ihr üben? (optional)',
	whatHint: 'z. B. den schnellen Teil ab Takt 40',
	send: 'Vorschlagen',
	noMessage: 'Die App verschickt keine Nachricht. Die anderen sehen den Vorschlag auf ihrer Startseite, und du kannst ihn danach selbst weiterschicken. Auch wer die Termine plant, kann ihn sehen.',
	tell: 'Die App hat niemandem geschrieben. Sag den anderen am besten kurz Bescheid.',
	message: (title: string) => `${title}: Wann könnt ihr?`,
	notPlaying: 'Eine Stimmprobe vorschlagen kann, wer gerade im Orchester mitspielt.',
	noInstrument: 'Dafür muss die App wissen, was du spielst. Trag dein Instrument hier ein:',
	errors: {
		section: 'Bitte wählen, mit wem du proben möchtest.',
		alone: 'Außer dir spielt das hier gerade niemand.',
		past: 'Bitte nur Termine ab heute angeben.',
		tooMany: (max: number) => `Du hast schon ${max} offene Vorschläge. Schließ erst einen davon ab.`
	}
} as const;
