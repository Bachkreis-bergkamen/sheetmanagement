/** What the reminder and check jobs send and report (#157, #144, #159). */
export const reminders = {
	pushOff: 'Weder Benachrichtigungen noch E-Mail sind eingerichtet.',
	quiet: 'Nachtruhe, nichts verschickt.',
	noDevices: 'Noch hat niemand Benachrichtigungen erlaubt, und kein E-Mail-Konto ist verbunden.',
	noCalendar: 'Der Kalender konnte nicht geladen werden.',
	nothing: 'Nichts zu erinnern.',
	byMail: (n: number) => `${n} davon per E-Mail.`,
	notReached: (n: number) => `${n} nicht zugestellt, nächstes Mal noch einmal.`,
	sent: (n: number, left: number) => `${n === 1 ? '1 Erinnerung' : `${n} Erinnerungen`} verschickt${left ? `, ${left} beim nächsten Mal` : ''}.`,
	signupTitle: (event: string) => `${event}: Kommst du?`,
	signupBody: (when: string) => `${when}. Du hast noch nicht zu- oder abgesagt.`,
	/** A date people said yes to moved, changed place or is gone (#594). */
	changed: {
		moved: (event: string) => `Verschoben: ${event}`,
		place: (event: string) => `Neuer Ort: ${event}`,
		off: (event: string) => `Fällt aus: ${event}`
	},
	changedBody: (now: string, before: string, again: boolean) => `Jetzt: ${now}\nBisher: ${before}\n${again ? 'Bitte antworte für den neuen Termin noch einmal.' : 'Passt es dir nicht mehr? Dann ändere deine Antwort.'}`,
	offBody: (before: string) => `Der Termin findet nicht statt: ${before}`,
	/** The afternoon before a concert (#578). */
	eveTitle: (event: string) => `Morgen: ${event}`,
	loanDueTitle: (piece: string) => `${piece} bald zurückgeben`,
	loanOverdueTitle: (piece: string) => `${piece} ist überfällig`,
	loanBody: (from: string, due: string) => `Leihmaterial${from ? ` von ${from}` : ''}, Rückgabe bis ${due}.`,
	instrumentDueTitle: (instrument: string) => `${instrument} bald zurückgeben`,
	instrumentOverdueTitle: (instrument: string) => `${instrument} ist überfällig`,
	instrumentOwnBody: (due: string) => `Dein Leihinstrument, Rückgabe bis ${due}. Brauchst du es länger, frag im Profil an.`,
	instrumentCheckTitle: (name: string) => `${name}: Durchsicht fällig`,
	instrumentCheckBody: (due: string) => `Eingetragen für den ${due}.`,
	instrumentKeeperBody: (who: string, due: string) => `Verliehen an ${who}, Rückgabe bis ${due}.`,
	checkOk: 'Archiv und Kalender erreichbar.',
	checkFailed: (names: string) => `Nicht erreichbar: ${names}.`,
	checkFailedTitle: 'Verbindung zu Google gestört',
	checkFailedBody: (what: string) => `Nicht erreichbar: ${what}. Mehr auf der Status-Seite.`,
	checkOkTitle: 'Verbindung zu Google wieder in Ordnung',
	checkOkBody: 'Archiv und Kalender sind wieder erreichbar.',
	maintainersTold: (n: number) => (n === 1 ? '1 Person aus der Entwicklung benachrichtigt.' : `${n} Personen aus der Entwicklung benachrichtigt.`),
	errorsNone: 'Keine neuen Fehler.',
	errorsNew: (n: number) => (n === 1 ? '1 neue Fehlerart.' : `${n} neue Fehlerarten.`),
	errorsTitle: (n: number) => (n === 1 ? 'Ein neuer Fehler in der App' : `${n} neue Fehler in der App`),
	errorsBody: (place: string, message: string, more: number) => `${place}: ${message}${more ? ` und ${more} weitere` : ''}. Mehr auf der Status-Seite.`
} as const;
