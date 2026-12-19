/** A concert's Bestuhlungsplan from its sign-ups: who sits where, and what's still empty. */
export const bestuhlung = {
	title: 'Bestuhlung',
	pageTitle: (concert: string) => `Bestuhlung: ${concert}`,
	/** On the concert's page, beside the sign-ups. */
	link: 'Bestuhlungsplan',
	lead: 'Aus den Zusagen, in der App und direkt in der Tabelle. Leere, umrandete Stühle braucht das Programm, aber niemand hat dafür zugesagt.',
	withMaybe: '„Vielleicht“ mit einplanen',
	conductor: 'Dirigent',
	conductorShort: 'Dir.',
	maybe: 'vielleicht',
	empty: 'niemand',
	/** Hover on an empty chair: "Oboe 2: niemand". */
	emptyChair: (part: string) => `${part}: niemand zugesagt`,
	roster: 'Nach Stimmen',
	/** A string section's stands: "Pult 1". */
	stand: (n: number) => `Pult ${n}`,
	summary: (yes: number, maybe: number, empty: number) =>
		[`${yes} ${yes === 1 ? 'Zusage' : 'Zusagen'}`, maybe && `${maybe} vielleicht`, empty && `${empty} ${empty === 1 ? 'Stuhl' : 'Stühle'} leer`].filter(Boolean).join(' · '),
	noInstrument: (names: string) => `Ohne Instrument zugesagt: ${names}`,
	open: (n: number) => `${n} ${n === 1 ? 'Mitglied hat' : 'Mitglieder haben'} noch nicht geantwortet.`,
	nobody: 'Noch keine Zusagen. Sobald jemand zusagt, steht hier der Plan.',
	notSetUp: 'Anmeldungen: Fehlt noch in der Tabelle. Bitte einmal „Tabelle einrichten“ ausführen.',
	print: 'Drucken'
} as const;
