/** "Bitte proben" (#615): asked on "Meine Noten", counted on the rehearsal plan. */
export const rehearsalAsks = {
	ask: 'Bitte proben',
	/** On a phone, beside the part. */
	short: 'Proben',
	/** The button once asked, with the passage if there is one. */
	asked: (passage: string) => (passage ? `Probenwunsch: ${passage}` : 'Probenwunsch'),
	title: (piece: string) => `Bitte proben: ${piece}`,
	lead: 'Wer den Probenplan macht, sieht nur, wie viele sich das wünschen, nie deinen Namen. Wünschen es sich mindestens drei aus deiner Stimme, stehen auch Instrument und Stellen dabei.',
	passage: 'Welche Stelle?',
	optional: 'freiwillig',
	passageHint: 'ab Takt 40',
	send: 'Wünschen',
	change: 'Ändern',
	takeBack: 'Zurücknehmen',
	close: 'Schließen',
	gone: 'Für dieses Stück ist keine Probe mehr geplant.',
	failed: 'Dein Wunsch konnte nicht gespeichert werden. Bitte versuch es noch einmal.',
	/** On the rehearsal plan. */
	total: (n: number) => (n === 1 ? '1 Probenwunsch' : `${n} Probenwünsche`),
	section: (instrument: string, n: number, passages: string[]) => `${instrument} (${n})${passages.length ? `: ${passages.join(' · ')}` : ''}`,
	explain: 'Probenwünsche kommen aus „Meine Noten“, ohne Namen. Instrument und Stellen stehen dabei, wenn sich mindestens drei aus einer Stimme das Stück wünschen. Nach der Probe verschwinden sie.',
	/** In "Meine Daten herunterladen" and the preview before a member is deleted. */
	data: 'Probenwünsche',
	dataConcert: 'Konzert',
	dataPiece: 'Stück',
	dataPassage: 'Stelle',
	dataAt: 'Gewünscht am'
};
