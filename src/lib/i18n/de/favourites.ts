/** The audience's favourite piece (#668), on the concert's page and in "Zu erledigen". */
export const favourites = {
	title: 'Lieblingsstück des Abends',
	lead: (votes: number) => (votes === 1 ? 'Eine Stimme aus dem Publikum' : `${votes} Stimmen aus dem Publikum`),
	votes: (n: number) => (n === 1 ? '1 Stimme' : `${n} Stimmen`),
	greetings: 'Grüße aus dem Publikum',
	waiting: 'Wartet auf dich: Das sehen bisher nur alle, die Programme bearbeiten.',
	show: 'Allen zeigen',
	remove: 'Löschen',
	confirmRemove: 'Diesen Gruß löschen?',
	failed: 'Das ließ sich nicht speichern. Bitte versuch es noch einmal.',
	todo: (n: number) => (n === 1 ? 'Ein Gruß aus dem Publikum' : `${n} Grüße aus dem Publikum`)
};
