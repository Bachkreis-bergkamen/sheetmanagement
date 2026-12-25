/**
 * The tour for new members, retaken from /profil. Each step says one thing in `body`; `how` holds
 * the hand-holding ("Tippe auf …"), open in the full guide and behind "Genauer erklären" in the
 * short one. Words in „…“ are what the app itself says: change both together.
 */
export const tour = {
	label: 'Tour durch die App',
	welcome: (name: string) => (name ? `Willkommen, ${name}!` : 'Willkommen!'),
	/** The welcome's question: how someone rates themselves decides how much is explained. */
	ask: 'Wie möchtest du die App kennenlernen?',
	modes: {
		short: { title: 'Kurzeinstieg', who: 'Ich finde mich in Apps schnell zurecht.', size: (n: number) => `${n} Schritte, etwa 1 Minute` },
		full: { title: 'Ausführliche Führung', who: 'Ich lasse mir gern alles in Ruhe zeigen.', size: (n: number) => `${n} Schritte, etwa 4 Minuten` }
	},
	skip: 'Überspringen',
	skipHint: 'Du findest die Tour jederzeit im Profil.',
	skipHintOpen: 'Aufhören kannst du jederzeit.',
	explain: 'Genauer erklären',
	end: 'Tour beenden',
	back: 'Zurück',
	next: 'Weiter',
	finish: 'Fertig',
	step: (n: number, of: number) => `Schritt ${n} von ${of}`,
	setupOffer: {
		title: 'Das Wichtigste kennst du',
		body: 'Magst du die App noch kurz für dich einrichten?',
		start: 'Einrichten',
		later: 'Später'
	},
	steps: {
		textSize: { title: 'Kannst du alles gut lesen?', body: 'Wähl die Schriftgröße, die dir angenehm ist. Sie gilt sofort und überall in der App.' },
		home: { title: 'Dein nächster Termin', body: 'Hier steht immer, was als Nächstes ansteht. Mit einem Tipp sagst du zu oder ab.' },
		parts: { title: 'Meine Noten', body: 'Deine Stimmen für die nächsten Proben und Konzerte, passend zu deinem Instrument.' },
		calendar: { title: 'Kalender', body: 'Alle Proben und Konzerte. Hier antwortest du auch auf spätere Termine.' },
		pieces: { title: 'Archiv', body: 'Alle Stücke des Orchesters mit Noten und Hörbeispielen.' },
		more: { title: 'Mehr', body: 'Hier findest du alles Weitere, zum Beispiel das Archiv mit allen Stücken.' },
		instruments: { title: 'Dein Instrument', body: 'Hier trägst du ein, was du spielst. Danach richtet sich „Meine Noten“.' },
		view: { title: 'Ansicht und Schrift', body: 'Hell oder dunkel, größer oder kleiner: Hier stellst du es ein.' },
		notifications: { title: 'Erinnerungen', body: 'Lass dich an Proben und offene Antworten erinnern.' },
		install: { title: 'Aufs Handy', body: 'Leg die App auf den Startbildschirm, dann öffnet sie sich mit einem Tipp.' },
		done: { title: 'Fertig!', body: 'Viel Spaß beim Spielen. Die Tour findest du hier jederzeit wieder.' },
		doneOpen: { title: 'Fertig!', body: 'Viel Spaß beim Spielen. Hell, dunkel und die Schriftgröße findest du unter „Mehr“.' }
	},
	how: {
		home: ['Unter dem Termin tippst du auf „Ich komme“, „Vielleicht“ oder „Ich kann nicht“.', 'Das kannst du später jederzeit ändern.', 'Ein Tipp auf den Termin zeigt Ort, Zeit und Programm.'],
		parts: ['Tippe auf den Knopf mit deiner Stimme, um die Noten zu öffnen.', 'Mit „Offline speichern“ hast du sie auch im Probenraum ohne Netz.', 'Falsches Instrument? Tippe oben auf „Ändern“.'],
		calendar: ['Tippe in der Leiste auf „Kalender“.', 'Tippe auf einen Termin, um ihn zu öffnen und zu antworten.', 'Ein Punkt am Datum oder „Antwort fehlt“ heißt: Wir wissen noch nicht, ob du kommst.'],
		pieces: ['Tippe in das Feld und schreib den Titel oder Komponisten.', 'Tippe auf ein Stück, um Noten und Hörbeispiele zu sehen.', 'Du findest das Archiv unter „Mehr“.'],
		more: ['Tippe auf „Mehr“, dann öffnet sich eine Liste mit allen Seiten.', 'Ganz unten stellst du hell oder dunkel und die Schriftgröße ein.', 'Verlaufen? „Übersicht“ bringt dich immer zum Anfang zurück.'],
		instruments: ['Tippe auf „Über dich“ und wähl dein Instrument aus.', 'Tippe danach auf „Speichern“.'],
		view: ['Tippe auf „Ansicht und Schrift“.', 'Oben wählst du hell, dunkel oder wie dein Gerät, darunter die Schriftgröße.'],
		notifications: ['Tippe auf „Benachrichtigungen & Kalender“ und schalte sie ein.', 'Fragt dein Gerät nach, tippe auf „Erlauben“.'],
		install: ['Tippe auf diese Zeile, wenn du die Tour beendet hast.', 'Eine Anleitung mit Bildern zeigt dir jeden Schritt für dein Gerät.']
	},
	retake: 'Tour noch einmal machen',
	retakeHint: 'Als Kurzeinstieg oder als ausführliche Führung.'
} as const;
