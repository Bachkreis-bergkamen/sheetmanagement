/** Parts members upload when the archive lacks one, and the look someone takes before they go in. */
export const offers = {
	/** On /scan-wunsch, once a piece is chosen. */
	question: 'Hast du die Stimme selbst?',
	lead: 'Lade sie als PDF oder als Fotos hoch. Jemand aus dem Notenteam schaut kurz drüber, dann steht sie allen zur Verfügung.',
	choose: 'Fotos oder PDF auswählen',
	more: 'Weitere Seite',
	pages: 'Deine Seiten, in dieser Reihenfolge',
	page: (n: number) => `Seite ${n}`,
	removePage: (name: string) => `${name} entfernen`,
	send: 'Abschicken',
	preparing: 'Seiten werden vorbereitet …',
	sending: 'Wird hochgeladen …',
	thanks: (part: string) => `Danke! „${part}“ ist angekommen. Du bekommst Bescheid, sobald jemand sie geprüft hat.`,
	or: 'Du hast sie auch nicht?',
	/** The link to all this beside a missing part. */
	link: 'Hochladen oder wünschen',
	/** On /scan-wunsch before a piece is chosen: gaps in the member's own part. */
	yours: 'Fehlt für dein Instrument',
	yoursLead: 'Hast du eine davon zu Hause oder in der Mappe? Tippe darauf und lade sie hoch.',
	missingIn: (part: string, piece: string) => `${part} für ${piece} hochladen`,
	mine: 'Von dir hochgeladen',
	withdraw: 'Zurückziehen',
	withdrawAsk: (part: string) => `„${part}“ zurückziehen? Die hochgeladene Datei wird gelöscht.`,
	status: { waiting: 'wird geprüft', accepted: 'im Archiv', declined: 'nicht übernommen' },
	problems: {
		badFile: 'Eine der Dateien lässt sich nicht lesen. Es gehen PDFs und Fotos.',
		tooLarge: (mb: number) => `Das ist zu groß (höchstens ${mb} MB). Lade nur die eine Stimme hoch.`,
		tooMany: (pages: number) => `Das sind mehr als ${pages} Seiten. Lade nur die eine Stimme hoch.`,
		waiting: (max: number) => `Von dir warten schon ${max} Stimmen auf die Prüfung. Mehr geht, sobald sie durch sind.`,
		rate: 'Das waren viele auf einmal. Bitte versuch es in einer Stunde wieder.',
		full: 'Der Speicher des Orchesters ist voll. Sag bitte der Verwaltung Bescheid.',
		already: (part: string) => `„${part}“ hat schon jemand hochgeladen. Sie wird gerade geprüft.`,
		notHere: 'Zu diesem Stück lassen sich hier keine Stimmen hochladen. Wünsch dir stattdessen einen Scan.',
		failed: 'Das Hochladen hat nicht geklappt. Bitte versuch es noch einmal.'
	},
	/** On /meldungen, for those who look after the archive. */
	review: 'Von Mitgliedern hochgeladen',
	uploaded: 'Neue Stimme',
	look: 'PDF ansehen',
	accept: 'Ins Archiv übernehmen',
	acceptHint: 'Legt die Datei mit dem richtigen Namen in den Stückordner in Drive. Offene Scan-Wünsche dafür sind dann erledigt.',
	accepted: (name: string) => `Übernommen: ${name}`,
	decline: 'Ablehnen',
	declineNote: 'Warum nicht, z. B. „Seite 2 fehlt“ (optional)',
	declineConfirm: 'Ablehnen und löschen',
	declined: 'Abgelehnt.',
	gone: 'Diese Stimme hat schon jemand geprüft, oder sie wurde zurückgezogen.',
	taken: (file: string) => `Im Stückordner liegt schon „${file}“. Lehne diese Datei ab, oder benenne zuerst die andere um.`,
	/** The note on a scan wish that an upload answered. */
	wishNote: 'Von einem Mitglied hochgeladen.',
	todo: (part: string) => `${part} – hochgeladen, bitte prüfen`,
	push: {
		newTitle: 'Noten zum Prüfen',
		acceptedTitle: 'Deine Noten sind im Archiv',
		declinedTitle: 'Deine Noten wurden nicht übernommen',
		body: (piece: string, part: string) => `${piece}: ${part}`
	},
	/** In "Meine Daten herunterladen" and the preview before a member is deleted. */
	data: 'Hochgeladene Stimmen',
	dataPiece: 'Stück',
	dataPart: 'Stimme',
	dataComment: 'Hinweis',
	dataStatus: 'Stand',
	dataNote: 'Antwort',
	dataAt: 'Hochgeladen'
} as const;
