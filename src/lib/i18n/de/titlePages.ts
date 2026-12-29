/** Composers and arrangers an assistant reads from the notes, /stuecke/angaben/titelseiten. */
export const titlePages = {
	title: 'Angaben aus den Noten',
	lead: 'Komponist und Arrangeur stehen meist auf der ersten Seite. Ein Assistent liest sie dort ab.',
	notSetUp: 'Dafür braucht die App den Fotospeicher.',
	prepareTitle: '1. Für den Assistenten vorbereiten',
	prepareLead: (n: number) => (n === 1 ? 'Bei 1 Stück fehlt noch das Bild der Titelseite.' : `Bei ${n} Stücken fehlt noch das Bild der Titelseite.`),
	prepareHint: 'Lass die Seite so lange offen und sichtbar.',
	prepare: 'Titelseiten vorbereiten',
	preparing: (n: number, all: number, title: string) => `Stück ${n} von ${all}: ${title}`,
	stop: 'Anhalten',
	notPrepared: (titles: string) => `Nicht geklappt: ${titles}`,
	askTitle: '2. Den Assistenten fragen',
	waiting: (n: number) => (n === 1 ? '1 Stück wartet darauf, gelesen zu werden.' : `${n} Stücke warten darauf, gelesen zu werden.`),
	askLead: 'Ein verbundener Assistent wie Claude liest die Titelseiten und füllt nur leere Felder aus.',
	reload: 'Neu laden',
	remarksTitle: 'In den Noten steht etwas anderes',
	remarksLead: 'Hier hat der Assistent nichts geändert. Schau nach und berichtige die Angaben, wenn die Noten recht haben.',
	picture: (title: string) => `Die Titelseiten von „${title}“`,
	edit: 'Angaben bearbeiten',
	done: 'Erledigt',
	nothing: 'Gerade gibt es nichts abzulesen.'
} as const;
