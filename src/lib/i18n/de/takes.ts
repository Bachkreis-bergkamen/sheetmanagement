/** Practice recordings from the section (#666), in the practice viewer. */
export const takes = {
	/** The button in the toolbar and the panel's name. */
	title: 'Einspielungen',
	empty: 'Noch hat niemand etwas eingespielt. Spiel eine schwere Stelle vor, dann können die anderen mit deiner Stimme dazu üben.',
	none: 'Zu dieser Stimme gibt es noch keine Einspielung.',
	you: 'Von dir',
	record: 'Stelle einspielen',
	recordHint: 'Höchstens drei Minuten. Du hörst sie dir erst an und entscheidest dann, ob du sie teilst.',
	recording: 'Aufnahme läuft',
	stop: 'Fertig',
	listen: 'Deine Aufnahme',
	label: 'Welche Stelle?',
	placeholder: 'z. B. Takt 40 bis 56, langsam',
	whoHears: 'Hören können sie alle, die diese Stimme spielen, und die Notenwarte. Dein Name steht dabei.',
	share: 'Teilen',
	sharing: 'Wird geteilt …',
	shared: 'Geteilt. Danke fürs Vorspielen!',
	discard: 'Verwerfen',
	remove: 'Löschen',
	removeTake: (label: string) => `Einspielung löschen: ${label}`,
	confirmRemove: (label: string) => `Die Einspielung „${label}“ löschen? Das lässt sich nicht rückgängig machen.`,
	unplayable: 'Dieses Gerät kann die Aufnahme nicht abspielen. Mit einem neueren Browser oder Betriebssystem geht es.',
	problems: {
		insecure: 'Dieser Browser kann hier nicht aufnehmen.',
		noMic: 'Kein Mikrofon: Erlaube der App in den Einstellungen des Browsers, es zu benutzen.',
		failed: 'Das hat nicht geklappt. Bitte versuch es noch einmal.',
		label: 'Bitte schreib dazu, welche Stelle es ist.',
		sound: 'Die Aufnahme ließ sich nicht lesen. Bitte nimm sie noch einmal auf.',
		tooLong: 'Die Aufnahme ist zu groß. Bitte nimm eine kürzere Stelle auf.',
		perPart: (max: number) => `Du hast zu dieser Stimme schon ${max} Einspielungen. Lösch erst eine alte.`,
		perMember: (max: number) => `Du hast schon ${max} Einspielungen. Lösch erst ein paar alte.`,
		rate: 'Das waren viele auf einmal. Bitte versuch es in einer Stunde wieder.',
		full: 'Der Speicher des Orchesters ist voll. Sag bitte der Verwaltung Bescheid.',
		notYours: 'Das ist nicht deine Einspielung.'
	},
	/** In "Meine Daten herunterladen" and the preview before a member is deleted. */
	data: 'Einspielungen',
	dataLabel: 'Stelle',
	dataFile: 'Stimme (Datei)',
	dataSeconds: 'Sekunden',
	dataAt: 'Aufgenommen'
};
