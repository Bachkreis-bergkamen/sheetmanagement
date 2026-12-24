export const organise = {
	title: 'Verwaltung',
	/** The dashboard's parts: what waits, the next dates with their tools, the shortcuts. */
	all: (n: number) => `Alle ${n} ansehen`,
	next: 'Als Nächstes',
	noDates: 'Keine Termine im Kalender.',
	answers: { yes: (n: number) => (n === 1 ? '1 Zusage' : `${n} Zusagen`), maybe: (n: number) => `${n} vielleicht`, no: (n: number) => (n === 1 ? '1 Absage' : `${n} Absagen`) },
	/** The tools of one date, short enough to sit side by side. */
	tools: { programme: 'Programm', rehearsalPlan: 'Probenplan', attendance: 'Anwesenheit', seating: 'Bestuhlung', duties: 'Dienste', tickets: 'Karten' },
	/** Beside the next concert's programme: what members would like to play. */
	wishes: (n: number) => (n === 1 ? '1 Stückwunsch' : `${n} Stückwünsche`),
	shortcuts: 'Schnell anlegen',
	shortcut: { invite: 'Mitglied einladen', date: 'Termin eintragen', notice: 'Eltern informieren' }
} as const;
