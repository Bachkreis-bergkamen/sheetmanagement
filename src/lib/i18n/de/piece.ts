export const piece = {
	details: 'Angaben',
	/** The member's own parts at the top of the page (#216). */
	yourPart: (part: string) => `Deine Stimme: ${part}`,
	alsoPart: (part: string) => `Auch: ${part}`,
	yours: 'deine',
	reportedMissing: 'Als fehlend gemeldet',
	reportedMissingHint: 'Gemeldet, aber noch nicht bestätigt. Nach der Bestätigung steht ein Platzhalter im Ordner.',
	folder: 'Drive-Ordner',
	editShort: 'Bearbeiten',
	/** The organisers' pages of a piece, as tabs. */
	tabs: { label: 'Stück bearbeiten', details: 'Angaben', music: 'Noten', print: 'Drucken' },
	/** Over the one card with all parts. */
	partsTitle: 'Stimmen',
	/** A flexible arrangement: Stimme 1 to 5, in the key chosen above them. */
	flex: {
		key: 'Stimmung',
		all: 'Alle',
		wish: (n: number, key: string) => `Stimme ${n} in ${key} hochladen oder wünschen`,
		voice: (n: number) => `Stimme ${n}`,
		elsewhere: (key: string, keys: string[]) => `nicht in ${key}, nur in ${keys.join(', ').replace(/, (?=[^,]*$)/, ' und ')}`
	},
	/** Opens the other parts, for whoever has one of their own. */
	allParts: (n: number) => (n === 1 ? 'Alle Stimmen (1)' : `Alle ${n} Stimmen zeigen`),
	/** The page's tabs, one subject at a time. */
	views: { label: 'Bereiche des Stücks', music: 'Noten', about: 'Zum Stück', concerts: 'Konzerte' },
	listen: 'Anhören',
	/** After the part count in the banner. */
	lasts: (length: string) => `${length} Min.`,
	upcoming: 'Demnächst',
	recording: 'Hörbeispiel',
	recordings: 'Hörbeispiele',
	/** The chips choosing a movement or version of the Hörbeispiel. */
	recordingChoice: 'Satz oder Version',
	/** Under the Hörbeispiele: all movements together. */
	recordingsTotal: (length: string) => `Zusammen ${length}`,
	recordingLength: (length: string) => `Dauer ${length}`,
	saved: 'Gespeichert.',
	groups: {
		featured: 'Partitur & Solo',
		holz: 'Holzbläser',
		blech: 'Blechbläser',
		schlagwerk: 'Schlagwerk',
		tasten: 'Tasten & Harfe',
		gesang: 'Gesang',
		streicher: 'Streicher',
		sonstige: 'Stimmen für alle',
		other: 'Weitere Dateien'
	},
	partStatus: {
		ok: '',
		missing: 'fehlt',
		empty: 'leer',
		incomplete: 'Seiten fehlen'
	},
	missingSummary: (n: number) =>
		n === 1 ? '1 Stimme fehlt, ist leer oder es fehlen Seiten.' : `${n} Stimmen fehlen, sind leer oder es fehlen Seiten.`,
	playedAt: 'Gespielt bei',
	sections: 'Fassungen',
	playedBadge: 'gespielt',
	sectionHint: {
		played: 'Die Stimmen, die gespielt werden.',
		complete: 'Das komplette Werk, zum Nachschlagen.',
		movement: '',
		other: ''
	},
	sectionFolder: 'Diesen Ordner in Google Drive',
	otherVersions: 'Weitere Fassungen dieses Werks',
	moreBy: (composer: string) => `Weitere Werke von ${composer}`,
	/** A medley's songs, from "Inhalt". */
	contents: 'Inhalt',
	allSongs: (n: number) => `Alle ${n} Titel zeigen`,
	/** On a medley without songs, for whoever keeps the entries. */
	addContents: 'Inhalt eintragen',
	/** Opens the rest of a shortened composer line. */
	allComposers: (n: number) => `alle ${n} Komponisten`,
	/** "Weitere Werke von …" for a medley: by any of its composers. */
	moreByAny: 'Weitere Werke dieser Komponisten',
	again: 'Wieder spielen',
	againHint: 'Zeigt der Programmplanung, dass du das Stück gern wieder spielen würdest. Nochmal klicken nimmt es zurück.',
	againPlanned: 'Ist für ein Programm vorgemerkt.',
	allBy: (composer: string) => `Alle Werke von ${composer}`,
	playedAtNone: 'Noch in keinem Konzert eingetragen.',
	playedAtNoSheet: 'Erscheint, sobald die Daten eingerichtet sind.',
	noMusic: 'Keine Noten im Archiv, nur in der App eingetragen.',
	info: {
		duration: 'Dauer',
		publisher: 'Verlag',
		arranger: 'Arrangement',
		genre: 'Genre',
		difficulty: 'Schwierigkeit',
		reviewedAt: 'Geprüft am',
		notes: 'Notiz'
	},
	driveHint: 'Öffnet sich in Google Drive (Zugriff auf den Noten-Ordner nötig).',
	portrait: (name: string) => `Porträt von ${name}`,
	portraitCredit: 'Wikimedia Commons',
	picture: 'Bild',
	/** Names author and licence, as the free licences ask for it. */
	pictureCredit: (author: string | undefined, licence: string | undefined) => [author, licence, 'Wikimedia Commons'].filter(Boolean).join(', '),
	/** A film's title logo or an icon for it (#312). */
	filmPicture: (film: string) => `Bild zum Film ${film}`,
	musicalPicture: (musical: string) => `Bild zum Musical ${musical}`,
	bandPicture: (band: string) => `Logo von ${band}`,
	iconCredit: 'Iconify'
} as const;
