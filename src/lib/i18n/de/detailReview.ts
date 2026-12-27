/** Suggestions for missing details, one piece at a time, /stuecke/angaben/pruefen. */
export const detailReview = {
	title: 'Vorschläge prüfen',
	lead: 'Die App sucht, was bei einem Stück fehlt. Du sagst, ob es stimmt.',
	/** The button on "Angaben ergänzen". */
	start: 'Vorschläge prüfen',
	progress: (n: number, all: number) => `Stück ${n} von ${all}`,
	looking: 'Suche Vorschläge …',
	right: 'Was davon stimmt?',
	original: 'Länge des Originals',
	recordings: 'Welche Aufnahme passt?',
	noRecording: 'Keine davon',
	recordingLength: 'Länge der Aufnahme',
	tryAgain: 'Noch einmal versuchen',
	waiting: 'Für heute sind alle YouTube-Suchen verbraucht. Ab morgen Vormittag sucht die App weiter nach Aufnahmen.',
	take: 'Übernehmen und weiter',
	skip: 'Überspringen',
	byHand: 'Selbst bearbeiten',
	saved: 'Gespeichert.',
	done: (n: number) => (n === 1 ? 'Fertig, 1 Angabe ist ergänzt.' : `Fertig, ${n} Angaben sind ergänzt.`),
	nothingLeft: 'Keine Vorschläge mehr.',
	passed: (n: number) => (n === 1 ? 'Zu 1 Stück wurde nichts gefunden.' : `Zu ${n} Stücken wurde nichts gefunden.`),
	showSkipped: (n: number) => (n === 1 ? '1 übersprungenes Stück zeigen' : `${n} übersprungene Stücke zeigen`)
} as const;
