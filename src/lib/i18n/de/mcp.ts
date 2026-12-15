/** KI-Assistenten über MCP (docs/wiki/MCP.md): die Zustimmung, die Liste auf /profil, der Export. */
export const mcp = {
	consent: {
		title: 'App verbinden',
		lead: (app: string) => `${app} möchte mit deinem Konto auf die Noten-App zugreifen.`,
		address: 'Danach geht es zurück zu',
		addressHint: 'Kennst du diese Adresse nicht, dann brich hier ab. Den Namen der App kann sich jede App selbst geben, die Adresse nicht.',
		as: (who: string) => `Angemeldet als ${who}`,
		canTitle: 'Die App darf',
		read: 'Alles in der App lesen, was du selbst sehen kannst: Stücke, Termine, Fahrten und je nach deinen Rechten auch die Seiten der Verwaltung',
		write: 'In deinem Namen alles tun, was du in der App selbst tun darfst: zusagen, dich für Fahrten anmelden, Dienste übernehmen und je nach deinen Rechten verwalten',
		writeHint: 'Ohne diesen Haken kann die App nur lesen.',
		never: 'Nie mehr, als du selbst darfst. Passwörter, Zugangslinks und verbundene Apps bleiben bei dir. Was die App liest, geht an ihren Anbieter.',
		allow: 'Erlauben',
		deny: 'Abbrechen',
		badClient: 'Diese App ist nicht bekannt. Verbinde sie bitte noch einmal von der App aus.',
		badRedirect: 'Die Rücksprung-Adresse dieser App stimmt nicht. Verbinde sie bitte noch einmal von der App aus.',
		failed: 'Das ging gerade nicht. Bitte versuch es noch einmal.'
	},
	profile: {
		title: 'Verbundene Apps',
		lead: 'KI-Assistenten wie Claude, die du mit deinem Konto verbunden hast. Sie handeln nur in deinem Namen und nie mit mehr Rechten als du.',
		none: 'Noch keine App verbunden.',
		howTo: 'Zum Verbinden in der App diese Adresse als MCP-Server eintragen:',
		copy: 'Adresse kopieren',
		copied: 'Kopiert',
		since: (day: string) => `verbunden ${day}`,
		used: (day: string) => `zuletzt ${day}`,
		read: 'lesen',
		readWrite: 'lesen und ändern',
		revoke: 'Trennen',
		confirmRevoke: (app: string) => `${app} trennen? Die App kommt dann nicht mehr an dein Konto, bis du sie neu verbindest.`,
		revoked: 'Getrennt.',
		failed: 'Das ging gerade nicht. Bitte versuch es noch einmal.'
	},
	export: {
		title: 'Verbundene Apps',
		app: 'App',
		address: 'Adresse',
		scope: 'Rechte',
		since: 'Verbunden seit',
		used: 'Zuletzt genutzt',
		token: 'Schlüssel',
		tokenStored: 'nur als Prüfsumme gespeichert'
	}
} as const;
