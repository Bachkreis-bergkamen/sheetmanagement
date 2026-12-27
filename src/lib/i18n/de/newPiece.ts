/** A new piece with suggestions, /stuecke/neu. */
export const newPiece = {
	title: 'Neues Stück',
	lead: 'Tippe den Namen ein. Die App sucht das Werk und füllt aus, was sie dazu findet.',
	checkLead: 'Stimmt alles? Ändern kannst du es auch später noch.',
	which: 'Welches Stück ist es?',
	whichHint: 'z. B. Die Moldau',
	composerOptional: 'Komponist, falls du ihn weißt',
	similar: 'Vielleicht schon im Archiv:',
	pick: 'Welches davon ist es?',
	loadingWork: 'Hole die Angaben …',
	nothing: 'Zu diesem Namen wurde kein Werk gefunden. Trag das Stück einfach selbst ein.',
	offline: 'Die Suche ist gerade nicht erreichbar. Du kannst das Stück selbst eintragen.',
	noneOfThem: 'Keins davon, ich trage es selbst ein',
	byHand: (title: string) => `„${title}“ selbst eintragen`,
	untitled: 'Ohne Titel',
	from: (source: string) => `Vorschlag, ${source}`,
	originalLength: (length: string, source: string) => `Original etwa ${length} (${source})`,
	saveWithMusic: 'Anlegen und Noten hochladen',
	saveOnly: 'Ohne Noten anlegen',
	save: 'Anlegen',
	back: 'Zurück zur Suche',
	musicHint: 'Für die Noten entsteht gleich der passend benannte Ordner im Notenarchiv.'
} as const;
