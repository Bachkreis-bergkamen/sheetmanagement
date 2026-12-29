/** A member's own scores, on their device only (/ueben/eigene). */
export const ownScores = {
	title: 'Eigene Noten',
	/** Under its line in the Übebereich. */
	teaser: 'Üben, was du willst: aus IMSLP oder als PDF.',
	lead: 'Übst du gerade ein eigenes Stück? Hol es in die App, mit Stift, Metronom und Stimmgerät.',
	back: 'Eigene Noten',
	add: 'PDF oder Fotos hinzufügen',
	/** Where they are, and what that means. */
	onlyHere: 'Diese Noten liegen nur auf diesem Gerät, auch ohne Netz. Niemand sonst sieht sie, und es gibt keine Kopie: Löschst du die App oder die Browserdaten, sind sie weg.',
	list: 'Deine eigenen Noten',
	total: (count: number, size: string) => `${count === 1 ? '1 Stück' : `${count} Stücke`}, ${size} auf diesem Gerät`,
	megabytes: (amount: string) => `${amount} MB`,
	edit: (title: string) => `„${title}“ bearbeiten`,
	gone: 'Diese Noten sind nicht auf diesem Gerät.',
	noStorage: 'Dein Browser kann hier keine Noten speichern. In einem privaten Fenster geht das nicht.',
	form: {
		add: 'Noten hinzufügen',
		edit: 'Noten bearbeiten',
		title: 'Titel',
		composer: 'Komponist',
		part: 'Stimme',
		partHint: 'z. B. Cello oder Klavierauszug',
		/** The fold with small pictures of the pages. */
		sortPages: 'Seiten sortieren',
		pages: 'Seiten in ihrer Reihenfolge',
		pagesLoading: 'Seiten werden geladen …',
		pagesFailed: 'Die Seiten lassen sich nicht anzeigen.',
		onePage: 'Diese Noten haben nur eine Seite.',
		save: 'Speichern',
		saving: 'Speichert …',
		cancel: 'Abbrechen',
		remove: 'Vom Gerät löschen',
		confirmRemove: (title: string) => `„${title}“ mit allen Eintragungen von diesem Gerät löschen? Das lässt sich nicht rückgängig machen.`
	},
	problems: {
		notPdf: 'Das ist kein PDF. Lade die Datei auf IMSLP noch einmal herunter und warte, bis sie fertig geladen ist.',
		badPhoto: 'Aus den Fotos ließ sich kein PDF machen.',
		noRoom: 'Nicht gespeichert. Vielleicht ist auf dem Gerät kein Platz mehr.',
		order: 'Die Seiten dieser Datei lassen sich nicht umsortieren.',
		failed: 'Das hat nicht geklappt. Bitte versuch es noch einmal.'
	},
	search: {
		title: 'Auf IMSLP suchen',
		lead: 'IMSLP ist eine freie Notenbibliothek mit Werken, deren Urheberrecht abgelaufen ist.',
		label: 'Stück und Komponist',
		placeholder: 'z. B. Dvořák Cellokonzert',
		button: 'Suchen',
		searching: 'Sucht …',
		results: 'Gefundene Werke',
		none: 'Dazu gibt es auf IMSLP nichts. Versuch es mit dem Komponisten und einem Wort aus dem Titel.',
		offline: 'Zum Suchen brauchst du Netz.',
		tooMany: 'Zu viele Suchen auf einmal. Warte kurz und versuch es noch einmal.',
		there: 'Direkt auf IMSLP suchen',
		/** For the work tapped. */
		steps: 'So kommt es in die App',
		stepOpen: 'Öffne die Seite des Werks. Einzelne Stimmen stehen dort unter „Parts“.',
		open: 'Seite auf IMSLP öffnen',
		stepLoad: 'Lade dort das PDF herunter. IMSLP lässt dich dabei manchmal ein paar Sekunden warten.',
		stepAdd: 'Komm hierher zurück und füge die Datei hinzu.',
		choose: 'Heruntergeladene Datei wählen',
		licence: 'In Deutschland sind Werke frei, wenn der Komponist seit mehr als 70 Jahren tot ist. IMSLP zeigt bei jeder Ausgabe, wo sie frei ist.'
	}
};
