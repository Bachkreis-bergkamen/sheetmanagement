/** Everything waiting for you, in one list (#185). */
export const todo = {
	title: 'Zu erledigen',
	lead: 'Alles, was gerade auf dich wartet, an einem Ort. Jede Zeile führt dahin, wo du es erledigst.',
	empty: 'Nichts offen. Schön!',
	/** Before a deadline: polls and rented music. */
	until: (date: string) => `bis ${date}`,
	kinds: {
		report: 'Meldungen',
		request: 'Zugangsanfragen',
		newcomer: 'Mitspiel-Anfragen',
		wish: 'Ideen für die App',
		loan: 'Leihmaterial zurückgeben',
		instrument: 'Leihinstrumente',
		duty: 'Dienste besetzen',
		website: 'Fehlt auf der Website',
		photo: 'Fotos, Aufnahmen und Geschichten freigeben',
		greeting: 'Grüße aus dem Publikum',
		attendance: 'Anwesenheit eintragen',
		poll: 'Terminumfragen beantworten',
		other: 'Außerdem'
	} as Record<string, string>
} as const;
