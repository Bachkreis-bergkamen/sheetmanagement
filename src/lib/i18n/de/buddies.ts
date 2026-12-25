/** Buddies for new members (#667): /patenschaften and the start page. */
export const buddies = {
	title: 'Patenschaften',
	lead: 'Wer neu ist, bekommt jemanden zur Seite, der sich auskennt: Wo sitze ich, was ziehe ich an, wer hat den Schlüssel?',
	offer: {
		title: 'Ich helfe gern',
		on: 'Du bist dabei. Sobald du für jemanden da sein kannst, sagt dir die App Bescheid.',
		off: 'Du kennst dich aus und magst Neuen durch die ersten Proben helfen? Dann melde dich hier.',
		note: 'Wer neu ist, sieht dann deinen Namen, dein Instrument und deine E-Mail-Adresse. Aufhören kannst du jederzeit.',
		join: 'Ich helfe gern',
		leave: 'Nicht mehr mithelfen',
		confirmLeave: 'Nicht mehr mithelfen? Deine laufenden Patenschaften enden dann.'
	},
	/** On the page and the start page: the person who looks after the reader. */
	yours: 'Für dich da',
	yoursText: (name: string) => `${name} hilft dir bei allem, was am Anfang unklar ist. Frag einfach.`,
	write: 'E-Mail schreiben',
	mailSubject: 'Eine Frage zum Orchester',
	helping: 'Du bist da für',
	helpingText: 'Sag bei der nächsten Probe hallo und zeig, wo alles ist.',
	manage: 'Zusammenbringen',
	newcomer: 'Wer ist neu?',
	choosePerson: 'Bitte wählen',
	buddy: 'Wer hilft?',
	best: 'Wer am besten passt, steht oben: gleiches Orchester, gleiche Stimme, noch wenige andere.',
	busy: (n: number) => (n === 1 ? 'hilft schon einer Person' : `hilft schon ${n} Personen`),
	young: 'Hat Eltern in der App: Sag ihnen bitte auch, wer hilft.',
	noOffers: 'Noch hat sich niemand gemeldet. Erzähl bei der nächsten Probe davon.',
	pair: 'Zusammenbringen',
	paired: (newcomer: string, buddy: string) => `${buddy} ist jetzt für ${newcomer} da.`,
	running: 'Laufende Patenschaften',
	none: 'Gerade gibt es keine.',
	pairLine: (buddy: string, newcomer: string) => `${buddy} hilft ${newcomer}`,
	ends: (day: string) => `endet von selbst am ${day}`,
	end: 'Beenden',
	confirmEnd: (newcomer: string) => `Die Patenschaft für ${newcomer} beenden?`,
	profileState: 'Neuen durch die ersten Proben helfen',
	choose: 'Bitte wähle zwei verschiedene Mitglieder.',
	gone: 'Diese Person hilft nicht mehr mit. Bitte wähle jemand anderen.',
	failed: 'Das ließ sich nicht speichern. Bitte versuch es noch einmal.',
	push: {
		newcomer: 'Jemand ist für dich da',
		newcomerBody: (name: string) => `${name} hilft dir durch die ersten Proben.`,
		buddy: 'Du bist jetzt für jemanden da',
		buddyBody: (name: string, instrument: string) => `${name}${instrument ? ` (${instrument})` : ''} ist neu. Sag bei der nächsten Probe hallo.`
	},
	/** In "Meine Daten herunterladen" and the preview before a member is deleted. */
	data: 'Patenschaften',
	dataOffer: 'Hilft gern',
	dataAs: 'Du bist',
	dataNew: 'neu dabei',
	dataBuddy: 'für jemanden da',
	dataSince: 'Seit'
};
