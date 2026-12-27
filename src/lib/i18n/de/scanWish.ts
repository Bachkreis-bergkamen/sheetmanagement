export const scanWish = {
	title: 'Noten fehlen?',
	lead: 'Fehlt ein Stück oder eine Stimme im Archiv? Wünsch dir einen Scan, oder lade die Stimme gleich selbst hoch.',
	/** The links that lead here, each after its question. */
	button: 'Scan wünschen',
	partIn: (part: string, piece: string) => `„${part}“ für ${piece} hochladen oder wünschen`,
	pieceMissing: 'Stück nicht dabei?',
	partMissing: 'Fehlt eine Stimme oder stimmt etwas nicht?',
	noMusic: 'Du brauchst die Noten?',
	signInNeeded: 'Zum Wünschen bitte anmelden.',
	pieceTitle: 'Welches Stück?',
	pieceHint: 'z. B. „Bolero“',
	/** Under the title while typing: pieces the archive has, to choose one of its parts. */
	inArchive: 'Schon im Archiv. Fehlt dort eine Stimme? Dann tippe auf das Stück:',
	notInArchive: 'Nicht im Archiv: Du wünschst dir das ganze Stück.',
	composer: 'Komponist (optional)',
	otherPiece: 'Anderes Stück',
	wholePiece: 'Von diesem Stück sind noch keine Noten im Archiv. Du wünschst dir das ganze Stück.',
	part: 'Welche Stimme fehlt?',
	number: 'Nummer',
	present: (parts: string) => `Schon im Archiv: ${parts}`,
	comment: 'Hinweis (optional)',
	commentHint: 'z. B. „Noten liegen im roten Ordner“ oder „für die Probe am Freitag“',
	send: 'Scan wünschen',
	thanks: 'Danke! Dein Wunsch steht jetzt beim Scan-Team auf der Liste.',
	already: 'Das steht schon auf der Liste des Scan-Teams.',
	titleMissing: 'Bitte gib den Titel des Stücks an.',
	partNeeded: 'Bitte wähl aus, welche Stimme fehlt.',
	hasPart: (part: string) => `„${part}“ ist schon im Archiv. Stimmt damit etwas nicht? Dann melde es beim Stück.`,
	failed: 'Der Wunsch konnte gerade nicht gespeichert werden. Bitte versuch es noch einmal.',
	mine: 'Deine Wünsche',
	/** What has become of a wish, by its report's status. */
	status: { open: 'wird geprüft', scan: 'beim Scan-Team', done: 'gescannt', dismissed: 'geht leider nicht' }
} as const;
