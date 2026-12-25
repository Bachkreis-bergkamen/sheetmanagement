/** A full set of parts to print for a concert (#195). */
export const partSet = {
	link: 'Stimmensatz',
	title: 'Stimmensatz',
	lead: (players: number) =>
		`Vorschlag für ${players === 1 ? '1 aktives Mitglied' : `${players} aktive Mitglieder`}: ein Ausdruck pro Person, bei Streichern einer pro Pult (einstellbar unter Einstellungen → Instrumente). Ändere, was nicht passt, und druck alles als eine PDF.`,
	players: (n: number) => (n === 1 ? '1 spielt' : n ? `${n} spielen` : 'niemand'),
	copies: (part: string) => `Ausdrucke von ${part}`,
	noMusic: 'Keine Noten im Archiv.',
	total: (copies: number, parts: number) => `${copies} ${copies === 1 ? 'Ausdruck' : 'Ausdrucke'} von ${parts} ${parts === 1 ? 'Stimme' : 'Stimmen'}`,
	build: 'Als eine PDF',
	building: (i: number, n: number) => `Stimme ${i} von ${n} …`,
	notPdf: 'keine PDF',
	fileName: 'Stimmensatz',
	orchestra: 'Für',
	allOrchestras: 'Alle Orchester',
	apply: 'Anzeigen'
} as const;
