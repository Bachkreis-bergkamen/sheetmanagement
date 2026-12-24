export const pieces = {
	title: 'Notenarchiv',
	lead: 'Alle Stücke mit allen Stimmen.',
	empty: 'Sobald Google Drive verbunden ist, erscheinen hier alle Stücke aus dem Notenarchiv.',
	failed: 'Das Notenarchiv konnte gerade nicht geladen werden. Versuch es gleich noch einmal.',
	loading: 'Das Notenarchiv wird gerade aus Drive eingelesen. Das dauert bis zu zehn Minuten; schau dann noch einmal vorbei.',
	checkStatus: 'Verbindung prüfen',
	search: 'Archiv filtern: Titel, Komponist, Stimme, Notiz …',
	searchLabel: 'Archiv filtern',
	needsWork: 'Mit Lücken',
	/** No conductor's score in the archive, beside the other status. */
	noScore: 'Partitur fehlt',
	/** Beside the bar for the voices of the Besetzung, in place of "Stimmen fehlen". */
	percent: (percent: number) => `${percent} %`,
	voicesThere: (there: number, total: number, percent: number) =>
		`${there} von ${total} Stimmen da (${percent} %), ${total - there} ${total - there === 1 ? 'fehlt' : 'fehlen'} (${100 - percent} %)`,
	noMusic: 'Ohne Noten',
	byComposer: (composer: string) => `Werke von ${composer}`,
	clearComposer: 'Komponisten-Filter entfernen',
	categoryFiles: 'Dateien zu dieser Kategorie',
	count: (n: number) => (n === 1 ? '1 Stück' : `${n} Stücke`),
	parts: (n: number) => (n === 1 ? '1 Stimme' : `${n} Stimmen`),
	noResults: 'Nichts gefunden.',
	clearSearch: 'Suche leeren',
	// Found not by the title but by a part or a note on the piece.
	foundParts: (instruments: string) => `Stimme: ${instruments}`,
	foundNote: (excerpt: string) => `Notiz: ${excerpt}`,
	/** Found by one of a medley's songs ("Inhalt"). */
	foundSong: (song: string) => `Enthält: ${song}`,
	/** After the first two composers of a medley: "Bizet, Offenbach und mehr". */
	moreComposers: 'und mehr',
	filter: 'Filter',
	filterGroups: { news: 'Neu', mine: 'Für mich', programs: 'Orchester', categories: 'Genre', difficulty: 'Schwierigkeit', length: 'Dauer', state: 'Zustand' },
	lengths: { kurz: 'Bis 5 Min.', mittel: '5–10 Min.', lang: 'Über 10 Min.' },
	myPart: 'Mit meiner Stimme',
	assigned: 'Mir zugeteilt',
	coming: 'In kommenden Konzerten',
	withRecording: 'Mit Hörbeispiel',
	// What was put in Drive in the last weeks (#lib/music/recent.ts).
	newPieces: 'Neue Stücke',
	newParts: 'Neue Stimmen zu älteren Stücken',
	newForMe: 'Neue Stimme für mich',
	newMark: 'Neu',
	newMarkLabel: 'Neu seit deinem letzten Besuch',
	newPiece: (parts: number) => (parts === 1 ? 'Neues Stück mit 1 Stimme' : `Neues Stück mit ${parts} Stimmen`),
	newPartsLine: (labels: string, more: number) => (more ? `Neu: ${labels} und ${more} weitere` : `Neu: ${labels}`),
	newSection: (section: string, parts: number) => (parts === 1 ? `Neu: ${section} mit 1 Stimme` : `Neu: ${section} mit ${parts} Stimmen`),
	newSinceVisit: (n: number) => (n === 1 ? '1 Stück mit neuen Noten seit deinem letzten Besuch' : `${n} Stücke mit neuen Noten seit deinem letzten Besuch`),
	showNew: 'Zeigen',
	periods: { week: 'In den letzten 7 Tagen', lastWeek: 'Vor ein bis zwei Wochen', earlier: 'Vor zwei bis vier Wochen', none: 'Ohne Neues' },
	status: {
		ok: '',
		missing: 'Stimmen fehlen',
		// Pages missing inside a part's PDF (UNVOLLSTÄNDIG in the file name), not a missing part.
		incomplete: 'Seiten fehlen',
		empty: 'Keine Noten',
		none: 'Nicht im Archiv'
	}
} as const;
