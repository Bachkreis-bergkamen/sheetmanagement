/** Small pictures of pages, to put them in order: own scores and uploaded parts. */
export const pageOrder = {
	hint: 'Falsche Reihenfolge? Tippe auf eine Seite und dann auf die Stelle, an die sie soll.',
	picked: (n: number) => `Seite ${n} gewählt. Tippe auf die Stelle, an die sie soll.`,
	moved: (from: number, to: number) => `Seite ${from} ist jetzt Seite ${to}.`,
	move: (name: string) => `${name} verschieben`,
	putHere: (n: number) => `An Stelle ${n} legen`,
	earlier: 'Weiter nach vorn',
	later: 'Weiter nach hinten',
	done: 'Fertig'
};
