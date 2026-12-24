/** A concert's Bestuhlungsplan from its sign-ups: who sits where, and what's still empty. */
export const bestuhlung = {
	title: 'Bestuhlung',
	pageTitle: (concert: string) => `Bestuhlung: ${concert}`,
	/** On the concert's page, beside the sign-ups. */
	link: 'Bestuhlungsplan',
	lead: 'Aus den Zusagen. Leere, umrandete Stühle braucht das Programm, aber niemand hat dafür zugesagt.',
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
	summary: (yes: number, maybe: number, empty: number, free: number) =>
		[`${yes} ${yes === 1 ? 'Zusage' : 'Zusagen'}`, maybe && `${maybe} vielleicht`, empty && `${empty} ${empty === 1 ? 'Stuhl' : 'Stühle'} leer`, free && `${free} frei gehalten`].filter(Boolean).join(' · '),
	noInstrument: (names: string) => `Ohne Instrument zugesagt: ${names}`,
	open: (n: number) => `${n} ${n === 1 ? 'Mitglied hat' : 'Mitglieder haben'} noch nicht geantwortet.`,
	nobody: 'Noch keine Zusagen. Sobald jemand zusagt, steht hier der Plan.',
	notSetUp: 'Anmeldungen: Fehlt noch in den Daten. Bitte einmal unter Einstellungen → Daten „Jetzt einrichten“ wählen.',
	print: 'Drucken',
	/** Changing the plan by hand. */
	addPerson: 'Name eintragen',
	addPersonLead: 'Für Aushilfen oder Zusagen, die nicht über die App kamen.',
	name: 'Name',
	instrument: 'Instrument',
	part: 'Stimme',
	add: 'Eintragen',
	manual: 'eingetragen',
	remove: (what: string) => `${what} entfernen`,
	addFree: 'Freier Platz',
	free: 'bleibt frei',
	/** Who could take an empty chair (#616). */
	stepIn: {
		title: (part: string) => `Wer könnte einspringen: ${part}`,
		ask: 'Wer könnte einspringen?',
		lead: 'Wer noch nicht zu- oder abgesagt hat. Tippe auf jemanden für eine fertige Nachricht; verschicken musst du sie selbst.',
		none: 'Niemand mit diesem Instrument ist noch offen.',
		family: (group: string, n: number) => `Andere ${group} (${n})`,
		maybe: 'hat „Vielleicht“ gesagt',
		open: 'hat noch nicht geantwortet',
		other: (orchestras: string) => (orchestras ? `spielt in ${orchestras}` : 'spielt in einem anderen Orchester'),
		copy: 'Kopieren',
		copied: 'Kopiert',
		close: 'Schließen',
		message: (about: { name: string; part: string; title: string; when: string; place?: string; program: string[] }) =>
			[
				`Hallo ${about.name}, für „${about.title}“ fehlt uns noch ${about.part}. Hättest du Zeit und Lust einzuspringen?`,
				`${about.when}${about.place ? `, ${about.place}` : ''}`,
				about.program.length ? `Programm: ${about.program.join(', ')}` : '',
				'Hier kannst du zu- oder absagen:'
			]
				.filter(Boolean)
				.join('\n')
	},
	moveUp: 'Nach vorn',
	moveDown: 'Nach hinten',
	invalid: 'Das ließ sich so nicht eintragen. Bitte Name und Instrument angeben.',
	failed: 'Konnte gerade nicht gespeichert werden. Bitte versuch es noch einmal.'
} as const;
