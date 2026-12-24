export const error = {
	title: 'Da ist etwas schiefgelaufen',
	notFound: 'Diese Seite gibt es nicht.',
	/** A page for people with a certain right. */
	noAccess: 'Diese Seite ist nur für das Orga-Team',
	noAccessLead: 'Du brauchst sie für deine Arbeit im Orchester? Dann frag jemanden aus der Verwaltung nach dem passenden Recht. Von hier aus geht es weiter:',
	/** Any other refusal; the reason stands below. */
	refused: 'Hier kommst du gerade nicht weiter',
	/** A parent account asking for something outside the parents' area. */
	forbidden: 'Das ist im Elternbereich nicht verfügbar.',
	notFoundLead: 'Vielleicht ist der Link alt oder ein Stück wurde umbenannt. Von hier aus geht es weiter:',
	unavailableTitle: 'Gerade nicht erreichbar',
	unavailable: 'Google antwortet gerade nicht. Gleich noch einmal versuchen.',
	retry: 'Noch einmal versuchen'
} as const;
