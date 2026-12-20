export const setup = {
	title: 'Daten',
	lead: 'Was ihr pflegt, liegt in der Datenbank der App (D1): Stücke, Konzerte, Programme, Mitglieder, Rechte, Anmeldungen, Leihmaterial, Notizen und Einstellungen.',
	tabs: 'Bereiche',
	present: 'vorhanden',
	absent: 'fehlt',
	off: 'nicht nötig, ausgeschaltet',
	ready: 'Alles eingerichtet. Neue Stücke aus Drive und Konzerte aus dem Kalender werden automatisch eingetragen.',
	run: 'Jetzt einrichten',
	rerun: 'Erneut prüfen',
	safe: 'Es werden nur fehlende Bereiche angelegt. Vorhandene Einträge bleiben unverändert.',
	done: 'Fertig.',
	created: (tabs: string) => `Angelegt: ${tabs}.`,
	database: (migrations: string) => `Datenbank: ${migrations} angewendet.`,
	problems: 'Hinweise zu den Daten',
	problem: {
		'missing-column': 'Spalte fehlt',
		'duplicate-piece': 'Stück doppelt',
		'duplicate-concert': 'Konzert doppelt',
		'unknown-piece': 'Stück nicht in „Stücke“',
		'unknown-concert': 'Konzert nicht in „Konzerte“',
		'ambiguous-concert': 'Mehrere Konzerte heißen so: bitte mit Datum, z. B. „Weihnachtskonzert (21.12.1957)“',
		'bad-date': 'Datum nicht lesbar',
		'duplicate-member': 'Mitglied doppelt',
		'unknown-right': 'Unbekanntes Recht'
	},
	row: (n: number) => `Zeile ${n}`,
	counts: (pieces: number, concerts: number, entries: number) =>
		`${pieces} Stücke · ${concerts} Konzerte · ${entries} Programmeinträge`
} as const;
