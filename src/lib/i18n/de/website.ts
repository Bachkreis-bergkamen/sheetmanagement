export const website = {
	title: 'Website',
	lead: 'Die Texte unserer Website, auf Deutsch und Englisch. Was du speicherst, ist nach wenigen Minuten für alle zu sehen.',
	notConnected: 'Die Website hat ihre Texte noch nicht geschickt. Sobald sie verbunden ist und jemand sie aufruft, erscheinen sie hier.',
	pages: 'Seiten der Website',
	german: 'Deutsch',
	english: 'Englisch',
	edit: 'Bearbeiten',
	editOf: (text: string) => `Bearbeiten: ${text}`,
	save: 'Speichern',
	cancel: 'Abbrechen',
	undo: 'Vorherige Fassung',
	reset: 'Ursprünglicher Text',
	saved: 'Gespeichert. In wenigen Minuten steht es auf der Website.',
	changedAt: (when: string) => `Geändert am ${when}`,
	changedCount: (n: number) => `${n} geändert`,
	checkEnglish: 'Zuletzt wurde nur der deutsche Text geändert. Passt der englische noch?',
	checkGerman: 'Zuletzt wurde nur der englische Text geändert. Passt der deutsche noch?',
	problems: {
		gone: 'Diesen Text gibt es auf der Website nicht mehr. Bitte die Seite neu laden.',
		empty: 'Bitte beide Sprachen ausfüllen.',
		tooLong: 'Das ist zu lang (höchstens 3000 Zeichen je Sprache).'
	}
} as const;
