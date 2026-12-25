/**
 * What the quick search (Ctrl+K) knows besides the menu's pages: names for what sits inside a
 * page, and the other words people look for it with. Only the server reads these.
 */
export const finder = {
	/** Titles of their own; everything else is named like on its page. */
	titles: {
		practiceTools: 'Metronom & Stimmgerät',
		instrument: 'Dein Instrument',
		look: 'Farbschema & Schriftgröße',
		signOut: 'Abmelden',
		idea: 'Idee für die App vorschlagen',
		orchestraFeatures: 'Funktionen ein- und ausschalten',
		data: 'Daten & Sicherung',
		status: 'Status der App'
	},
	/** Under a hit that has no page of its own. */
	inParts: 'In jeder geöffneten Stimme',
	/** Other words for each feature. */
	words: {
		random: 'zufall zufällig zufälliges zufallsspiel zufallsmodus random würfel würfeln überraschung blattspiel vom blatt',
		practiceTools: 'stimmen tuner stimmton kammerton liegeton a 440 bpm tempo takt klick',
		answerDates: 'zusagen absagen zusage absage anmelden abmelden verhindert urlaub krank abwesend länger weg',
		scanWish: 'scannen fehlt fehlende noten stimme einscannen hochladen',
		yourYear: 'rückblick jahresrückblick wrapped statistik',
		addPhotos: 'fotos bilder hochladen album video aufnahme eindrücke',
		idea: 'funktionswunsch feature verbesserung app fehler feedback melden vorschlagen',
		todo: 'aufgaben offen todo',
		install: 'installieren handy startbildschirm homescreen download herunterladen iphone android',
		instrument: 'instrumente stimme orchester name ändern angaben status pause pausieren',
		notifications: 'push mitteilungen erinnerung erinnerungen handy',
		mail: 'mail erinnerung benachrichtigung abbestellen',
		feed: 'kalenderabo abonnieren abo google apple outlook ical ics synchronisieren',
		photoConsent: 'einwilligung bilder erlaubnis video',
		look: 'dunkelmodus dark mode hell dunkel design groß größer lesbar textgröße',
		tour: 'hilfe anleitung einführung erklärung tutorial',
		forest: 'wald bäume gemeinsam ziel stunden katze',
		buddies: 'pate patin neue mitglieder helfen buddy mentor einsteiger',
		practiceTime: 'übebaum baum üben minuten stunden',
		myData: 'datenauskunft export dsgvo herunterladen',
		password: 'kennwort anmeldung login ändern',
		accessLink: 'login anmeldung gerät link',
		signOut: 'logout ausloggen konto account wechseln',
		everywhere: 'handy verloren gestohlen sitzung beenden ausloggen überall',
		apps: 'ki ai mcp claude chatgpt assistent verbinden',
		newcomers: 'anfragen interessenten neue website bewerbung einladen',
		orchestraSwitch: 'umbesetzen aufrücken schuljahr wechseln viele a-orchester b-orchester',
		composerTidy: 'komponist schreibweise vereinheitlichen genre ergänzen namen aufräumen',
		seasonReport: 'jahresbericht mitgliederversammlung statistik auswertung',
		approvePhotos: 'fotos bilder freigabe prüfen',
		organise: 'organisation leitung admin',
		invite: 'einladung einladungslink neues mitglied hinzufügen',
		sectional: 'stimmprobe registerprobe stimmgruppe verabreden treffen',
		addDate: 'termine probe konzert anlegen neu hinzufügen',
		orchestraFeatures: 'features einschalten ausschalten module',
		data: 'datenbank sicherung backup einrichten drive',
		status: 'fehler systemstatus version speicher google mailkonto',
		privacy: 'dsgvo',
		terms: 'agb regeln impressum'
	},
	/** Other words for the menu's pages, by address. */
	pages: {
		'/meine-noten': 'stimmen stimme noten üben programm offline',
		'/kalender': 'termine termin proben probe konzerte auftritte',
		'/stuecke': 'notenarchiv stücke noten partituren suchen',
		'/ueben': 'üben übungen notenlesen tonarten intervalle rhythmus gehörbildung tonleitern vom blatt transponieren spiel quiz abzeichen',
		'/chronik': 'geschichte früher vergangene konzerte statistik',
		'/wuensche': 'stückwünsche vorschlagen ideen',
		'/termine': 'umfrage abstimmung abstimmen doodle termin finden',
		'/fahrten': 'reise konzertfahrt probenfahrt probenwochenende packliste zimmer',
		'/fotos': 'bilder album eindrücke videos',
		'/kummerkasten': 'anonym nachricht sorgen beschwerde problem',
		'/profil': 'konto account einstellungen',
		'/meldungen': 'fehler probleme scannen scan team',
		'/fehlende-stimmen': 'lücken scannen',
		'/stuecke/angaben': 'besetzung komponist dauer',
		'/namen': 'umbenennen drive dateien',
		'/leihmaterial': 'geliehen verlag rückgabe',
		'/ensembles': 'chor chöre orchester partner',
		'/admin': 'rollen rechte zugang einladen',
		'/eltern/mitteilungen': 'eltern informieren nachricht',
		'/leihinstrumente': 'verleihen geige cello inventar',
		'/dienste': 'aufgaben helfer aufbau schichten',
		'/website': 'homepage texte seite bearbeiten',
		'/fotoerlaubnis': 'einwilligung bilder',
		'/ueben/stand': 'übefortschritt lehrer',
		'/einstellungen': 'logo farbe stil name funktionen'
	}
} as const;
