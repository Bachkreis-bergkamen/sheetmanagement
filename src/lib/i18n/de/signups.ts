export const signups = {
	title: 'Anmeldung',
	question: 'Bist du dabei?',
	/** On the page of another orchestra's concert or rehearsal, instead of the question. */
	notAsked: (orchestra: string) => `Dieser Termin ist für ${orchestra}. Du wirst nicht gefragt, kannst aber antworten, z. B. wenn du aushilfst.`,
	answerAnyway: 'Trotzdem antworten',
	answers: { yes: 'Ich komme', maybe: 'Vielleicht', no: 'Ich kann nicht' } as Record<string, string>,
	answerValues: { yes: 'Zusage', maybe: 'Vielleicht', no: 'Absage' } as Record<string, string>,
	yourAnswer: 'Deine Antwort',
	/** On the start page, after the short line "Du kommst" (#214): shows the buttons again. */
	change: 'ändern',
	/** In the calendar list: what you answered, or that the date still waits for it. */
	status: { yes: 'Du kommst', maybe: 'Vielleicht', no: 'Abgesagt', open: 'Antwort fehlt' } as Record<string, string>,
	/** "Mehrere beantworten" (#569): every date ahead on one page. */
	many: {
		title: 'Termine beantworten',
		lead: 'Alle kommenden Termine auf einen Blick. Gespeichert wird erst mit dem Knopf unten.',
		link: 'Mehrere beantworten',
		waiting: (n: number) => `${n} ${n === 1 ? 'Termin wartet' : 'Termine warten'} auf deine Antwort`,
		allYes: 'Alle offenen zusagen',
		away: 'Ich bin länger weg',
		awayHint: 'Setzt alle Termine in dieser Zeit auf „Ich kann nicht“, den ersten und letzten Tag eingeschlossen.',
		from: 'Von',
		to: 'Bis',
		setAway: 'Absagen eintragen',
		set: (n: number) => (n === 0 ? 'In dieser Zeit liegt kein Termin.' : `${n} ${n === 1 ? 'Termin' : 'Termine'} eingetragen, noch nicht gespeichert.`),
		save: (n: number) => (n === 0 ? 'Antworten speichern' : `${n} ${n === 1 ? 'Antwort' : 'Antworten'} speichern`),
		saved: (n: number) => (n === 1 ? 'Eine Antwort ist gespeichert.' : `${n} Antworten sind gespeichert.`),
		nothing: 'Es hat sich nichts geändert.',
		none: 'Gerade stehen keine Termine an.',
		back: 'Zum Kalender'
	},
	instrument: 'Instrument bei diesem Termin',
	ownInstrument: (instrument: string) => (instrument ? `wie im Profil (${instrument})` : 'wie im Profil'),
	comment: 'Kommentar (optional)',
	commentHint: 'z. B. komme später',
	details: 'Instrument oder Kommentar ändern',
	save: 'Speichern',
	saved: 'Gespeichert.',
	withdraw: 'Antwort zurückziehen',
	signInNeeded: 'Für Zu- und Absagen bitte anmelden.',
	notSetUp: 'Anmeldungen: Fehlt noch in den Daten. Bitte einmal unter Einstellungen → Daten „Jetzt einrichten“ wählen.',
	failed: 'Die Antwort konnte gerade nicht gespeichert werden. Bitte versuch es noch einmal.',
	queued: 'Auf dem Gerät gemerkt. Wird gesendet, sobald du wieder online bist.',
	gone: 'Diesen Termin gibt es nicht (mehr) oder er ist vorbei.',
	coverage: 'Besetzung',
	byPart: 'Nach Stimmen getrennt',
	summary: (yes: number, maybe: number, no: number, open: number) =>
		[`${yes} ${yes === 1 ? 'Zusage' : 'Zusagen'}`, maybe && `${maybe} vielleicht`, no && `${no} ${no === 1 ? 'Absage' : 'Absagen'}`, open && `${open} offen`]
			.filter(Boolean)
			.join(' · '),
	uncovered: 'niemand',
	noInstrument: 'Ohne Instrument',
	kinds: { yes: 'kommen', maybe: 'vielleicht', no: 'können nicht', open: 'offen' } as Record<string, string>,
	comments: 'Kommentare',
	noOne: 'Noch keine Antworten und keine Mitglieder mit Instrument.'
} as const;
