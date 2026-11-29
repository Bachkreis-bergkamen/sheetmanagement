import { FULL_GROWN_AGE, type Species, type TreeStage } from '#lib/practice/practice.ts';

/** Each kind of fruit tree, and its fruit after "mit". */
const deSpecies: Record<Species, { tree: string; fruit: string }> = {
	apple: { tree: 'Apfelbaum', fruit: 'Äpfeln' },
	cherry: { tree: 'Kirschbaum', fruit: 'Kirschen' },
	pear: { tree: 'Birnbaum', fruit: 'Birnen' },
	plum: { tree: 'Pflaumenbaum', fruit: 'Pflaumen' },
	quince: { tree: 'Quittenbaum', fruit: 'Quitten' },
	walnut: { tree: 'Walnussbaum', fruit: 'Walnüssen' }
};

/** Practice time ("Probenzeit"): opt-in on /profil, only visible to the member. */
export const practice = {
	title: 'Probenzeit',
	lead: 'Wie lange du die Noten deines Instruments geöffnet hattest, nach Woche und Monat, und ein Baum, der damit wächst.',
	private: 'Nur du siehst deine Probenzeit: nicht die Verwaltung, nicht andere Mitglieder, in keiner Auswertung.',
	how: 'Gezählt wird, solange eine Stimme deines Instruments aus „Meine Noten“ in der App offen und die Seite sichtbar ist. Nach 20 Minuten ohne Tippen, Blättern oder Taste pausiert die Zählung; ein Öffnen zählt höchstens 3 Stunden, ein Tag höchstens 12. Runden im Übebereich zählen auch, mit der Zeit, in der du antwortest. Noten in Drive oder auf Papier zählen nicht.',
	question: 'Möchtest du deine Probenzeit aufzeichnen?',
	turnOn: 'Probenzeit aufzeichnen',
	turnOff: 'Aufzeichnen ausschalten',
	on: 'Wird aufgezeichnet, solange eine Stimme aus „Meine Noten“ in der Probenansicht offen ist.',
	off: 'Ausgeschaltet. Deine bisherige Zeit bleibt, bis du sie löschst.',
	delete: 'Aufgezeichnete Zeit löschen',
	confirmDelete: 'Deine ganze aufgezeichnete Probenzeit löschen? Das lässt sich nicht rückgängig machen; der Baum fängt wieder als Samen an.',
	deleted: 'Gelöscht.',
	failed: 'Das hat nicht geklappt. Bitte gleich noch einmal versuchen.',
	week: 'Woche',
	month: 'Monat',
	view: 'Zeitraum',
	earlier: 'Früher',
	later: 'Später',
	thisWeek: 'Diese Woche',
	thisMonth: 'Dieser Monat',
	total: (duration: string) => `Zusammen ${duration}`,
	perDay: (day: string, duration: string) => `${day}: ${duration}`,
	nothing: 'In diesem Zeitraum noch keine Probenzeit.',
	/** "1 Std. 5 Min.", "25 Min.", "0 Min." */
	duration: (seconds: number) => {
		const minutes = Math.floor(seconds / 60);
		const hours = Math.floor(minutes / 60);
		return hours ? `${hours} Std.${minutes % 60 ? ` ${minutes % 60} Min.` : ''}` : `${minutes} Min.`;
	},
	tree: {
		title: 'Dein Baum',
		/** The stage's name: each early stage in three steps, then the fruit tree with its rings. */
		name: (stage: TreeStage) => {
			const tree = deSpecies[stage.species];
			if (stage.kind !== 'tree') {
				const base = { seed: ['Samen', 'Quellender Samen', 'Keimender Samen'], seedling: ['Setzling', 'Setzling mit vier Blättern', 'Kräftiger Setzling'], sapling: ['Kleiner Baum', 'Kleiner Baum mit Ästen', 'Junger Baum'] }[stage.kind][stage.step];
				return stage.grove ? `${base} · ${tree.tree}` : base;
			}
			const name = stage.age >= FULL_GROWN_AGE ? `Prächtiger ${tree.tree}` : stage.crown === 'fruit' ? `${tree.tree} mit ${tree.fruit}` : stage.crown === 'blossoms' ? `Blühender ${tree.tree}` : tree.tree;
			return stage.age === 1 ? name : `${name}, ${stage.age} Jahresringe`;
		},
		/** A line about the stage, under its name. */
		about: (stage: TreeStage) => {
			if (stage.kind === 'seed') return ['Liegt in der Erde und wartet auf die ersten Töne.', 'Jede Übestunde ist ein Schluck Wasser: der Samen quillt auf.', 'Ein erster Trieb sucht den Weg nach oben.'][stage.step];
			if (stage.kind === 'seedling') return ['Zwei Blätter, noch ganz zart. Dranbleiben!', 'Neue Blätter, und die Wurzeln greifen fester.', 'Steht schon gerade, wie eine gute Haltung beim Spielen.'][stage.step];
			if (stage.kind === 'sapling') return ['Der erste richtige Stamm.', 'Die ersten Äste wachsen zur Seite.', 'Fast ein richtiger Baum, nur noch etwas Geduld.'][stage.step];
			if (stage.age >= FULL_GROWN_AGE) return 'Vollendet. Nach dem nächsten Ring zieht er in deinen Hain, und ein neuer Samen kommt in die Erde.';
			if (stage.crown === 'fruit') return 'Erntezeit: Die Arbeit trägt Früchte.';
			if (stage.crown === 'blossoms') return 'Er blüht! Bald kommen die ersten Früchte.';
			return 'Jeder Jahresring steht für 20 Stunden Üben.';
		},
		/** The complete trees so far. */
		grove: (count: number) => (count === 1 ? 'Dein Hain: 1 vollendeter Baum' : `Dein Hain: ${count} vollendete Bäume`),
		all: (duration: string) => `Insgesamt ${duration} geübt`,
		next: (duration: string, stage: string) => `Noch ${duration} bis zur nächsten Stufe: ${stage}`,
		hint: 'Ab 10 Stunden wird aus dem Samen ein Setzling, ab 25 ein kleiner Baum, ab 45 ein Apfelbaum. Er bekommt alle 20 Stunden einen Jahresring, blüht ab 5 Ringen und trägt ab 9 Früchte. Nach 12 Ringen, bei 285 Stunden, ist er vollendet und zieht in deinen Hain um; dann wächst der nächste Obstbaum heran: Kirsche, Birne, Pflaume, Quitte, Walnuss.'
	},
	viewer: {
		back: 'Meine Noten',
		counting: 'Zählt als Probenzeit',
		today: (duration: string) => `Heute ${duration}`,
		idle: 'Noch am Üben? Hier tippen: die Pause zählt dann mit.',
		paused: 'Pausiert: tippe auf die Noten, um weiterzuzählen.',
		full: 'Dieses Öffnen hat 3 Stunden gezählt. Öffne die Stimme neu, um weiterzuzählen.',
		stopped: 'Probenzeit ist ausgeschaltet; hier zählt nichts mehr.',
		notCounting: 'Probenzeit ist aus.',
		turnOn: 'Im Profil einschalten',
		elsewhere: 'In Drive öffnen (zählt nicht)',
		failed: 'Die Noten ließen sich nicht laden.',
		title: (part: string, piece: string) => `${part} · ${piece}`,
		view: 'Ansicht',
		views: { auto: 'Automatisch', page: 'Ganze Seite', width: 'Seitenbreite', spread: 'Zwei Seiten', half: 'Halbe Seiten' },
		autoAs: (mode: string) => `Automatisch (${mode})`,
		zoom: 'Zoom',
		zoomIn: 'Vergrößern',
		zoomOut: 'Verkleinern',
		zoomReset: 'Zurück auf 100 %',
		fullscreen: 'Vollbild',
		exitFullscreen: 'Vollbild beenden',
		print: 'Drucken',
		printing: (page: number, pages: number) => `Druck wird vorbereitet: Seite ${page} von ${pages} …`,
		printFailed: 'Drucken hat nicht geklappt. Bitte versuch es noch einmal.',
		showControls: 'Leiste zeigen',
		hideControls: 'Leiste ausblenden',
		barBottom: 'Leiste nach unten',
		barTop: 'Leiste nach oben',
		turnHint: 'Blättern: an den linken oder rechten Rand tippen, mit den Pfeiltasten oder einem Blätterpedal.',
		tools: 'Werkzeuge',
		closeTools: 'Werkzeuge schließen',
		moveTools: 'Werkzeuge verschieben (Pfeiltasten, Escape: automatisch)',
		autoPlace: 'Automatisch platzieren',
		fold: 'Einklappen',
		toolsAt: (x: number, y: number) => `Werkzeuge bei ${x} % von links, ${y} % von oben`,
		toolsAuto: 'Werkzeuge automatisch platziert',
		popOut: 'In eigenem Fenster öffnen, z. B. für einen zweiten Bildschirm',
		popOutBlocked: 'Das Fenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.',
		windowTitle: (piece: string) => `Werkzeuge · ${piece}`,
		windowHint: 'Dieses Fenster lässt sich auf einen zweiten Bildschirm ziehen. Metronom, Stimmgerät und Hörbeispiel laufen hier weiter, auch wenn die Noten umgeblättert werden.'
	},
	recording: {
		title: 'Hörbeispiel',
		play: 'Hier abspielen',
		open: 'Aufnahme öffnen',
		hint: 'Lädt das Video von YouTube erst beim Abspielen.'
	},
	metronome: {
		title: 'Metronom',
		bpm: 'Schläge pro Minute',
		slower: 'Langsamer',
		faster: 'Schneller',
		tap: 'Tippen',
		tapHint: 'Im Tempo tippen, um es zu übernehmen.',
		tempo: 'Tempo',
		meter: 'Takt',
		noMeter: 'ohne Takt',
		count: 'Zählzeit',
		eighths: 'Achtel',
		dotted: 'Punktierte Viertel',
		start: 'Start',
		stop: 'Stopp'
	},
	tuner: {
		title: 'Stimmgerät',
		start: 'Mikrofon einschalten',
		stop: 'Beenden',
		listening: 'Spiel einen Ton …',
		noMic: 'Kein Zugriff aufs Mikrofon. Erlaube es in den Einstellungen des Browsers.',
		insecure: 'Das Mikrofon gibt der Browser nur über eine sichere Verbindung (https) frei.',
		tapToListen: 'Zum Zuhören tippen',
		reference: 'Kammerton a′',
		/** From C, German names: B is B flat, H is B. */
		notes: ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'] as string[],
		cents: (cents: number) => `${cents > 0 ? '+' : cents < 0 ? '−' : '±'}${Math.abs(cents)} Cent`,
		inTune: 'Stimmt',
		low: 'zu tief',
		high: 'zu hoch',
		last: 'zuletzt gehört',
		off: 'Mikrofon ist aus.'
	},
	drone: {
		title: 'Liegeton',
		note: 'Ton',
		octave: 'Oktave',
		fifth: 'mit Quinte',
		volume: 'Lautstärke',
		heard: 'Gehörten Ton nehmen',
		play: (note: string) => `${note} spielen`,
		stop: 'Liegeton aus'
	},
	marks: {
		title: 'Notizen',
		pen: 'Stift',
		graphite: 'Bleistift',
		red: 'Rot',
		blue: 'Blau',
		eraser: 'Radierer',
		undo: 'Rückgängig',
		clear: 'Seite leeren',
		confirmClear: 'Alle Notizen auf dieser Seite löschen?',
		done: 'Fertig',
		saving: 'Speichert …',
		saved: 'Gespeichert',
		queued: 'Auf dem Gerät gespeichert, wird gesendet, sobald du wieder online bist.',
		failed: (status: string) => (status ? `Nicht gespeichert (Fehler ${status}).` : 'Nicht gespeichert. Bitte die Verbindung prüfen.'),
		private: 'Nur du siehst deine Notizen.',
		symbolsTitle: 'Zeichen',
		symbols: { downbow: 'Abstrich', upbow: 'Aufstrich', breath: 'Atemzeichen', fermata: 'Fermate', pp: 'pianissimo', p: 'piano', mp: 'mezzopiano', mf: 'mezzoforte', f: 'forte', ff: 'fortissimo', cresc: 'crescendo', dim: 'decrescendo' },
		pageFull: 'Die Seite ist voll. Radier etwas weg oder nimm Zeichen, die brauchen kaum Platz.',
		nearlyFull: 'Die Seite ist fast voll. Zeichen brauchen kaum Platz.',
		sharedNote: 'Deiner Stimmgruppe angeboten. Sonst siehst nur du deine Notizen.',
		/** On /profil. */
		profileTitle: 'Notizen in deinen Noten',
		count: (parts: number) => (parts === 1 ? 'In einer Stimme.' : `In ${parts} Stimmen.`),
		deleteAll: 'Alle Notizen löschen',
		confirmDeleteAll: 'Alle deine Notizen in allen Stimmen löschen? Das lässt sich nicht rückgängig machen.'
	},
	/** Notes offered to and from the others who play the same part. */
	share: {
		share: 'Mit Stimmgruppe teilen',
		unshare: 'Nicht mehr teilen',
		confirm: 'Deine Notizen in dieser Stimme, so wie sie jetzt sind, deiner Stimmgruppe anbieten? Wer dieselbe Stimme spielt, sieht sie und kann sie übernehmen oder ablehnen.',
		confirmUnshare: 'Das Angebot zurückziehen? Was andere schon übernommen haben, bleibt bei ihnen.',
		nothing: 'Hier gibt es noch keine Notizen zum Teilen.',
		failed: 'Das hat nicht geklappt. Bitte versuch es noch einmal.',
		someone: 'Jemand aus deiner Stimmgruppe',
		offered: (name: string, count: number) => `${name} bietet dir ${count === 1 ? 'eine Notiz' : `${count} Notizen`} in dieser Stimme an.`,
		show: 'Ansehen',
		hide: 'Ausblenden',
		pick: 'Tippe eine angebotene Notiz an, um sie zu übernehmen.',
		onPage: (count: number) => (count ? `Auf dieser Seite: ${count}.` : 'Auf dieser Seite keine.'),
		take: 'Notiz übernehmen',
		takeAll: 'Alle übernehmen',
		decline: 'Ablehnen',
		done: 'Fertig',
		skipped: (count: number) => (count === 1 ? 'Eine Notiz passte nicht mehr auf die Seite.' : `${count} Notizen passten nicht mehr auf die Seite.`)
	},
	/** In "Meine Daten herunterladen". */
	data: 'Probenzeit',
	dataOn: 'Aufzeichnen',
	dataDay: 'Tag',
	dataMinutes: 'Minuten',
	dataMarks: 'Notizen in den Noten',
	dataFile: 'Datei',
	dataPage: 'Seite',
	dataStrokes: 'Striche'
} as const;
