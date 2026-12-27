export const concert = {
	/** In the public feed for the orchestra's website (#197). */
	publish: {
		title: 'Website',
		/** What the website still lacks about a concert ahead (#640), as links to the field. */
		gaps: { publish: 'Veröffentlichen', text: 'Text', textEn: 'Englischer Text', admission: 'Eintritt', programme: 'Programm', time: 'Uhrzeit', mail: 'Mail an Interessierte' },
		missing: (concert: string) => `${concert}: fehlt noch auf der Website`,
		gapsTitle: 'Das fehlt der Website noch',
		gapsLead: 'Tippe an, was fehlt, dann landest du gleich beim richtigen Feld.',
		gapsNone: 'Für die kommenden Konzerte steht alles auf der Website.',
		on: 'Auf der Website des Orchesters',
		off: 'Nicht auf der Website des Orchesters',
		publish: 'Veröffentlichen',
		withdraw: 'Zurückziehen',
		/** Below the switch for a concert ahead (#608). */
		inviteOff: 'Danach können Mitglieder mit einem fertigen Bild und Text Freunde und Familie einladen.',
		inviteOn: 'Mitglieder können oben auf dieser Seite Freunde und Familie einladen.',
		details: 'Texte und Karten für die Website',
		pieceTexts: 'Texte zu den Stücken zeigen',
		pieceTextsHint: 'Das Wissenswerte zu jedem Stück steht dann öffentlich im Programm fürs Handy, mit seinen Quellen. Lies es vorher einmal durch.',
		detailsHint: 'Alles freiwillig. Die Website zeigt die Sprache, in der sie gerade gelesen wird.',
		textDe: 'Text (deutsch)',
		textEn: 'Text (englisch)',
		ticketUrl: 'Link zu den Karten',
		ticketNoteDe: 'Hinweis zu Karten (deutsch)',
		ticketNoteEn: 'Hinweis zu Karten (englisch)',
		ticketNotePlaceholder: 'z. B. Eintritt frei, Spenden erbeten',
		save: 'Speichern',
		saved: 'Gespeichert',
		badLink: 'Der Link zu den Karten muss mit https:// beginnen.'
	},
	/** The website invites anyone to come and try this rehearsal. */
	openRehearsal: {
		title: 'Offene Probe',
		on: 'Steht auf der Website: Wer mag, kommt vorbei',
		off: 'Nur für Mitglieder',
		open: 'Auf der Website einladen',
		close: 'Wieder schließen',
		hint: 'Dann stehen Tag, Uhrzeit, Ort und die geplanten Stücke öffentlich unter „Mitspielen“. Wer kommen möchte, meldet sich dort an.',
		hintOn: 'Anmeldungen kommen per E-Mail ans Orchester. Spielt ein Jugendorchester mit, verschwindet die Probe von selbst von der Website.',
		impossible: 'Diese Probe lässt sich nicht öffnen.'
	},
	/** Opens the concert on the public website. */
	asVisitor: 'So sehen es Besucher',
	map: 'Karte',
	openInCalendar: 'Im Google Kalender',
	rehearsals: 'Proben',
	addRehearsal: 'Probe eintragen',
	noRehearsals: 'Keine Proben im Kalender.',
	pastRehearsals: (n: number) => (n === 1 ? '1 vergangene Probe' : `${n} vergangene Proben`),
	program: 'Programm',
	programEmpty: 'Noch kein Programm eingetragen.',
	programNoSheet: 'Erscheint, sobald die Daten eingerichtet sind.',
	programHint: 'Steht im Blatt „Programm“.',
	notInArchive: 'keine Noten im Archiv',
	archive: 'Aus der Chronik',
	dateUnknown: 'Datum unbekannt',
	preparesFor: 'Probe für',
	orchestras: {
		over: 'Orchester',
		all: 'Alle Orchester',
		change: 'Ändern',
		save: 'Speichern',
		hint: 'Nur wer in einem der angekreuzten Orchester spielt, sieht die Probe und wird bei „Wer kommt?“ mitgezählt.',
		none: 'Bitte mindestens ein Orchester ankreuzen.',
		saved: 'Orchester gespeichert.'
	},
	sharedFrom: 'Gleiches Programm wie',
	sharedWith: 'Dieses Programm gilt auch für',
	description: 'Notiz aus dem Kalender',
	views: { label: 'Ansicht', overview: 'Übersicht', planning: 'Planung' },
	/** The rows of "Planung" that no other text names. */
	areas: { parts: 'Noten', websiteAndTickets: 'Website und Karten' },
	lastAttendance: 'Anwesenheit der letzten Probe'
} as const;
