/** Many members change orchestra at once (#618), /admin/orchesterwechsel. */
export const orchestraSwitch = {
	title: 'Orchesterwechsel',
	lead: 'Viele Mitglieder auf einmal in ein anderes Orchester umstellen oder auf inaktiv setzen, etwa zum Schuljahr. Niemand bekommt eine Nachricht.',
	/** The link on /admin. */
	link: 'Orchesterwechsel für viele',
	from: 'Bisher in',
	to: 'Künftig',
	inactive: 'inaktiv',
	who: 'Wer wechselt?',
	all: 'Alle auswählen',
	none: 'Auswahl aufheben',
	preview: 'Vorschau',
	previewTitle: 'Stimmt das so?',
	previewLead: 'Noch ist nichts gespeichert. Du kannst den Wechsel danach 30 Tage lang mit einem Tipp zurücknehmen.',
	becomes: (before: string, after: string) => `${before} → ${after}`,
	becomesInactive: (orchestras: string) => `${orchestras}, wird inaktiv: behält den Zugang, zählt nicht mehr mit`,
	role: (roles: string) => `Bleibt ${roles}. Bei Bedarf unter „Mitglieder & Rechte“ ändern.`,
	save: (n: number) => (n === 1 ? '1 Mitglied umstellen' : `${n} Mitglieder umstellen`),
	back: 'Zurück zur Auswahl',
	last: (n: number, from: string, to: string, day: string) => `Zuletzt umgestellt: ${n === 1 ? '1 Mitglied' : `${n} Mitglieder`} von ${from} nach ${to}, am ${day}.`,
	undo: 'Rückgängig machen',
	undone: (left: number) =>
		left === 0 ? 'Der Wechsel ist zurückgenommen.' : `Der Wechsel ist zurückgenommen. ${left === 1 ? '1 Mitglied wurde' : `${left} Mitglieder wurden`} seitdem geändert und ${left === 1 ? 'bleibt' : 'bleiben'}, wie es jetzt ist.`,
	noUndo: 'Es gibt keinen Wechsel mehr, der sich zurücknehmen lässt.',
	choose: 'Wähle, wohin gewechselt wird.',
	nobody: 'Wähle aus, wer wechselt.',
	changed: 'Die Mitgliederliste hat sich inzwischen geändert. Lade die Seite neu und schau dir die Vorschau noch einmal an.',
	empty: 'Bei keinem Mitglied ist ein Orchester eingetragen.'
};
