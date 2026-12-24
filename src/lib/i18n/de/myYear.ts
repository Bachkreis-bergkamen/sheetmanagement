/** "Dein Jahr" (#592): a member's own look back. */
export const myYear = {
	lead: 'Was zusammengekommen ist. Diese Seite siehst nur du.',
	signInNeeded: 'Dein Jahr siehst du, wenn du als Mitglied angemeldet bist.',
	years: 'Jahr',
	empty: 'Noch steht hier nichts. Sobald du bei einer Probe oder einem Konzert dabei warst, fängt dein Jahr an.',
	concerts: (n: number) => (n === 1 ? 'Konzert' : 'Konzerte'),
	rehearsals: (n: number) => (n === 1 ? 'Probe' : 'Proben'),
	pieces: (n: number) => (n === 1 ? 'Stück' : 'verschiedene Stücke'),
	practised: 'geübt',
	practice: (days: number, month: string) => `Geübt an ${days === 1 ? 'einem Tag' : `${days} Tagen`}, am meisten im ${month}.`,
	composer: (name: string, pieces: number) => `Am meisten gespielt hast du ${name}: ${pieces} Stücke.`,
	debutsTitle: 'Zum ersten Mal im Programm',
	debutsLead: 'Das hatte das Orchester vorher noch nie gespielt.',
	monthsTitle: 'Monat für Monat',
	month: (month: string, concerts: number, rehearsals: number) =>
		`${month}: ${[concerts ? `${concerts} ${concerts === 1 ? 'Konzert' : 'Konzerte'}` : '', rehearsals ? `${rehearsals} ${rehearsals === 1 ? 'Probe' : 'Proben'}` : ''].filter(Boolean).join(', ') || 'nichts'}`,
	concertsTitle: 'Deine Konzerte',
	howCounted: 'Gezählt wird die Anwesenheitsliste. Wo keine geführt wurde, zählt deine Zusage.',
	shareTitle: (year: number) => `Mein Jahr ${year}`,
	share: (orchestra: string, year: number, parts: string[]) => `Mein Jahr ${year} (${orchestra}): ${parts.join(', ')}.`,
	/** The page's title, and its card on the start page. */
	title: (year: number) => `Dein Jahr ${year}`,
	cardHint: 'Konzerte, Proben und Stücke auf einen Blick',
	profileTitle: 'Dein Jahr',
	profileLead: 'Deine Konzerte, Proben und Stücke, Jahr für Jahr. Das siehst nur du.',
	open: 'Rückblick ansehen'
};
