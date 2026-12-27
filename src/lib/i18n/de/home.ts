export const home = {
	title: (orchestra: string) => `Notenarchiv des ${orchestra}`,
	hello: (name: string) => `Hallo ${name}`,
	upNext: 'Als Nächstes',
	allDates: 'Alle Termine',
	nextConcertEmpty: 'Sobald der Kalender verbunden ist, steht hier das nächste Konzert mit Programm.',
	noNextConcert: 'Gerade ist kein Konzert im Kalender eingetragen.',
	program: 'Programm',
	pieces: (n: number) => (n === 1 ? '1 Stück' : `${n} Stücke`),
	morePieces: (n: number) => `+ ${n} weitere`,
	/** Over the answer buttons docked above the tab bar: "Bist du am Samstag dabei?". */
	areYouIn: (day: string) => `Bist du am ${day} dabei?`,
	// "Neu im Archiv": music put in Drive in the last two weeks (#lib/server/archive-news.ts).
	newInArchive: 'Neu im Archiv',
	newForYou: (parts: string) => `Für dich: ${parts}`,
	/** Everything besides the dates, as one list (StartNews.svelte). */
	news: {
		title: 'Außerdem',
		more: (n: number) => `Noch ${n} anzeigen`
	},
	/** For two weeks after a concert or trip, for those who were there (#617). */
	recall: {
		title: 'Wie war’s?',
		lead: 'Fotos oder einen Eindruck hinzufügen',
		dismiss: 'Nicht mehr fragen'
	},
	/** A past concert on today's date (#619): "Heute vor 20 Jahren". */
	onThisDay: (years: number) => (years === 1 ? 'Heute vor einem Jahr' : `Heute vor ${years} Jahren`),
	/** The dates after the next one. */
	later: 'Danach',
	/** After "Antwort fehlt" on a later date: opens it to answer. */
	answerNow: 'Jetzt antworten',
	/** In the greeting: the next concert, "Herbstkonzert in 25 Tagen" (#221). */
	countdown: (concert: string, when: string) => `${concert} ${when}`,
	todo: {
		title: 'Wartet auf dich',
		/** All open work as one row after its count ("6 Dinge warten auf dich"); it opens to the list (#220). */
		summary: (n: number) => (n === 1 ? 'Sache wartet auf dich' : 'Dinge warten auf dich'),
		reports: (n: number) => (n === 1 ? 'offene Meldung' : 'offene Meldungen'),
		wishes: (n: number) => (n === 1 ? 'offener Wunsch' : 'offene Wünsche'),
		requests: (n: number) => (n === 1 ? 'Zugangsanfrage' : 'Zugangsanfragen'),
		loans: (n: number) => (n === 1 ? 'Rückgabe steht an' : 'Rückgaben stehen an'),
		attendance: (n: number) => (n === 1 ? 'Probe ohne Anwesenheit' : 'Proben ohne Anwesenheit'),
		polls: (n: number) => (n === 1 ? 'Terminumfrage' : 'Terminumfragen'),
		scans: (n: number) => (n === 1 ? 'Stimme zum Scannen' : 'Stimmen zum Scannen')
	}
} as const;
