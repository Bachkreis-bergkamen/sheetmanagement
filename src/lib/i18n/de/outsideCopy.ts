/** The encrypted copy outside Google and Cloudflare (#639), on the status page and in its notice. */
export const outsideCopy = {
	title: 'Kopie außerhalb von Google und Cloudflare',
	off: 'Ausgeschaltet. Einrichten: Wiki, Für Admins, „Zweite Sicherung außerhalb“.',
	offPill: 'Aus',
	missing: (names: string) => `Nur teilweise eingerichtet, daher aus. Es fehlt: ${names}.`,
	badKey: 'COPY_PUBLIC_KEY ist kein Schlüssel. `node scripts/outside-copy.mjs keys` erzeugt einen.',
	badUrl: 'COPY_URL muss mit https:// beginnen und den Bucket enthalten.',
	noDatabase: 'Ohne Datenbank gibt es nichts zu kopieren.',
	hint: 'Wiki, Für Admins, „Zweite Sicherung außerhalb“.',
	goesOn: (copied: number, left: number) => `${copied} ${copied === 1 ? 'Datei' : 'Dateien'} kopiert, ${left} noch offen; es geht von selbst weiter.`,
	done: (files: number) => `Fertig: Daten und ${files} ${files === 1 ? 'Datei' : 'Dateien'} liegen in der Kopie.`,
	upToDate: (files: number) => `Aktuell, mit ${files} ${files === 1 ? 'Datei' : 'Dateien'}. Die nächste Runde beginnt 30 Tage nach der letzten.`,
	last: (when: string, files: number) => `Letzte Kopie: ${when}, mit ${files} ${files === 1 ? 'Datei' : 'Dateien'}`,
	never: 'Noch keine fertige Kopie',
	underWay: 'Eine Runde läuft',
	overdueTitle: 'Zweite Sicherung überfällig',
	overdue: (days: number) => `Die letzte Kopie außerhalb ist älter als ${days} Tage.`,
	overdueFirst: (days: number) => `Seit ${days} Tagen ist die erste Kopie außerhalb nicht fertig geworden.`
};
