/** The areas of the profile, each a row there and the title of its own page (#625). Apart from profile.ts, which every page loads. */
export const profileAreas = {
	/** The rows by what they are about, as headings. */
	groups: { orchestra: 'Im Orchester', app: 'App einstellen', practice: 'Üben und Rückblick', account: 'Konto' },
	sections: {
		about: 'Über dich',
		aboutLead: 'Was du spielst und ob du gerade dabei bist. Danach richten sich deine Noten und die Besetzung.',
		notify: 'Benachrichtigungen & Kalender',
		notifyLead: 'Wie du von Proben und Konzerten erfährst.',
		look: 'Ansicht und Schrift',
		lookLead: 'Wie die App auf diesem Gerät aussieht.',
		signIn: 'Anmeldung & Sicherheit',
		signInLead: 'Womit du dich anmeldest.'
	},
	/** How an area stands now, under its name. */
	states: {
		noInstrument: 'Noch kein Instrument',
		devices: (count: number) => (count === 1 ? 'Auf 1 Gerät' : `Auf ${count} Geräten`),
		byMail: 'Per E-Mail',
		ownCalendar: 'Im eigenen Kalender',
		off: 'Aus',
		photos: { yes: 'Erlaubt', no: 'Nicht erlaubt', open: 'Noch nicht beantwortet' } as Record<string, string>,
		text: (size: string) => `Schrift ${size.toLowerCase()}`,
		year: 'Konzerte, Proben und Stücke',
		data: 'Ansehen und herunterladen',
		password: 'Mit Passwort',
		noPassword: 'Noch kein Passwort'
	}
} as const;
