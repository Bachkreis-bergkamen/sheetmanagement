/** "Für die nächste Probe" on top of the Übebereich: the pieces it rehearses, each one tap from the member's part. */
export const prepare = {
	title: (day: string) => `Für die Probe am ${day}`,
	planned: (when: string) => `Geprobt wird ${when}:`,
	/** Without a plan for it, the concert's whole programme stands here. */
	whole: (when: string) => `Noch kein Probenplan, deshalb das ganze Programm. Die Probe ist ${when}.`,
	practise: 'Aus der letzten Probe',
	listed: 'auf deiner Übeliste',
	noPart: 'Zur Seite des Stücks',
	more: (n: number) => `${n} weitere in „Meine Noten“`
};
