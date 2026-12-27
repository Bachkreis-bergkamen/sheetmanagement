export const myParts = {
	/** At each piece: brings out the practice list, asking for a rehearsal and reporting a problem. */
	actions: 'Mehr',
	less: 'Weniger',
	moreFor: (piece: string) => `Mehr zu „${piece}“`,
	lessFor: (piece: string) => `Weniger zu „${piece}“`,
	title: 'Meine Noten',
	lead: 'Deine Stimmen, in Programmreihenfolge.',
	empty: 'Nach der Anmeldung findest du hier deine Stimmen für jedes Konzert.',
	wholeProgram: 'Noch kein Probenplan, deshalb das ganze Programm.',
	concert: 'Konzert',
	jumpTo: 'Konzert wählen',
	more: (n: number) => (n === 1 ? 'Noch 1 Konzert' : `Noch ${n} Konzerte`),
	instrument: 'Instrument',
	number: 'Stimme',
	anyNumber: 'alle',
	pickInstrument: 'Was spielst du? Einmal auswählen, dann sind deine Noten immer hier.',
	unknownInstrument: (text: string) => `„${text}“ kennt die App nicht als Instrument. Bitte einmal auswählen.`,
	save: 'Speichern',
	saved: 'Gespeichert.',
	/** For members: the instrument goes into "Mitglieder" and follows them (#508). */
	savedEverywhere: 'Gilt auf allen deinen Geräten.',
	change: 'Ändern',
	show: 'Anzeigen',
	noConcert: 'Gerade steht kein Konzert mit Programm an.',
	/** Between two seasons (view.ts): the last concert's parts, until the next one has a programme. */
	lastConcert: 'Für das nächste Konzert gibt es noch kein Programm. Das sind deine Noten vom letzten.',
	noProgram: 'Für dieses Konzert ist noch kein Programm eingetragen.',
	shared: 'Gemeinsame Stimme',
	/** A part of another instrument that plays the missing one's voice (#548). */
	standIn: (instrument: string) => `Ersatz für ${instrument}`,
	takeStandIns: 'Ersatzstimmen mitnehmen',
	takeStandInsHint: 'In die PDF und den Auftrittsmodus. Schlüssel oder Stimmung können anders sein.',
	/** The button that opens a part: what the tap does, not just the instrument (#223). */
	open: (part: string) => `${part} öffnen`,
	noPart: (instrument: string) => `Keine Stimme für ${instrument}`,
	/** The Besetzung has the instrument, the folder has no part for it (#506). */
	partMissing: (instrument: string) => `Stimme für ${instrument} fehlt im Archiv`,
	/** The Besetzung has no such instrument: nothing is missing. */
	sitsOut: (instrument: string) => `${instrument} spielt hier nicht mit`,
	/** The part count when some are missing: a link to the first such piece. */
	missingLink: (n: number) => (n === 1 ? '1 Stimme fehlt – anzeigen' : `${n} Stimmen fehlen – anzeigen`),
	/** Under the concert's actions on a phone, where tooltips don't show (#508). */
	actionsHint: 'Auftrittsmodus: alle Stimmen im Vollbild, zum Blättern am Pult. Als eine PDF: zum Drucken oder fürs Tablet. Offline speichern: für die Probe ohne Empfang.',
	noMusic: 'Keine Noten im Archiv',
	missing: 'fehlt im Archiv',
	summary: (found: number, total: number) => `${found} von ${total} Stücken mit Stimme`,
	merge: 'Als eine PDF',
	/** Which of their parts someone plays at one concert: Geige I or Geige II, not both. */
	playing: {
		label: 'Im Konzert spielst du',
		inPiece: (piece: string) => `Deine Stimme in ${piece}`,
		forAll: 'Gilt für alle Stücke; einzelne Stücke stellst du unten um.',
		all: 'Alle',
		pick: (part: string) => `Nur ${part} zeigen`,
		/** Without an answer the pick is only theirs (#505); the answer is given on the concert's page. */
		savedOwn: 'Gemerkt. Zu- oder absagen kannst du beim Konzert.',
		answerFirst: 'Bitte antworte zuerst beim Konzert, dann lässt sich die Stimme wählen.',
		/** Opens the part pick for one piece, when it's the same as for the whole concert (#507). */
		differs: 'In diesem Stück anders …',
		saved: 'Gemerkt, auch bei deiner Antwort zum Konzert.',
		failed: 'Diese Stimme steht nicht bei deinen Instrumenten.'
	},
	/** Playing a concert from a tablet (#194). */
	concertMode: {
		open: 'Auftrittsmodus',
		hint: 'Deine Stimmen in Programmfolge im Vollbild. Blättern mit Tippen oder Pedal geht gleich ins nächste Stück, der Bildschirm bleibt an.',
		title: 'Auftrittsmodus',
		piece: 'Stück',
		night: 'Nacht',
		failed: 'Der Auftrittsmodus ließ sich nicht laden. Bitte lade die Seite neu.'
	},
	merging: (done: number, total: number) => `Lade Stimme ${done} von ${total} …`,
	mergeFailed: 'Die PDF konnte nicht erstellt werden. Die einzelnen Stimmen lassen sich weiter öffnen.',
	skipped: (n: number) =>
		n === 1 ? 'Eine Stimme fehlt in der PDF, sie ließ sich nicht laden:' : `${n} Stimmen fehlen in der PDF, sie ließen sich nicht laden:`,
	skipOffline: 'keine Verbindung',
	// The server's own words stay in the console (#508).
	skipHttp: (status: number) => (status === 403 ? 'nicht angemeldet' : status >= 500 ? 'die Datei ließ sich gerade nicht laden' : `Fehler ${status}`),
	skipUnreadable: 'die Datei ist keine lesbare PDF',
	mergeHint: 'Fügt deine Stimmen in Programmreihenfolge zu einer Datei zusammen, zum Drucken oder fürs Tablet.',
	mergeOff: 'Das Zusammenfügen geht nur mit Anmeldung.',
	pickInstruments: 'Was spielst du? Einmal auswählen, dann sind deine Noten immer hier.',
	paused: (until?: string) =>
		until ? `Du bist bis ${until} pausiert. Deine Noten siehst du trotzdem.` : 'Du bist gerade pausiert. Deine Noten siehst du trotzdem.',
	inactive: 'Du bist als inaktiv eingetragen. Deine Noten siehst du trotzdem.',
	profileHint: 'Ändern lässt sich das auch im Profil.'
} as const;
