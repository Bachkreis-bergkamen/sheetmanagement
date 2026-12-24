/** What to know on the day (#570): on a date's page, the start page, the parents' area and in the calendar feed. */
export const dateInfo = {
	title: 'Gut zu wissen',
	arrive: 'Da sein',
	by: (time: string) => `bis ${time} Uhr`,
	wear: 'Kleidung',
	bring: 'Mitbringen',
	note: 'Außerdem',
	add: 'Treffzeit, Kleidung und Mitbringen eintragen',
	change: 'Ändern',
	lead: 'Sehen alle, die zum Termin eingeladen sind, und Eltern. Vor einem Konzert schickt die App es am Nachmittag davor an alle, die zugesagt haben. Auf der Website erscheint es nicht.',
	arriveField: 'Da sein bis',
	meetField: 'Treffpunkt',
	meetHint: 'z. B. Bühneneingang, Hofseite',
	wearHint: 'z. B. ganz in Schwarz, geschlossene Schuhe',
	bringHint: 'z. B. Notenständer, Bleistift, etwas zu trinken',
	noteHint: 'z. B. Ende gegen 21 Uhr, danach gemeinsames Abbauen',
	save: 'Speichern',
	saved: 'Gespeichert.',
	badTime: 'Bitte eine Uhrzeit wie 16:15 angeben.',
	failed: 'Das konnte gerade nicht gespeichert werden. Bitte versuch es noch einmal.'
} as const;
