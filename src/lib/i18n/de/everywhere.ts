/** Signing out on every device (#637): on /profil/anmeldung and on a member's entry in /admin. */
export const everywhere = {
	title: 'Auf allen Geräten abmelden',
	lead: 'Wenn du ein Handy verloren hast oder irgendwo angemeldet geblieben bist: Alle anderen Geräte müssen sich dann neu anmelden. Hier bleibst du angemeldet.',
	also: 'Verbundene Apps verlieren den Zugang, und auf den anderen Geräten kommen keine Benachrichtigungen mehr an.',
	/** The link itself signs in anew, so it needs renewing where the lost device had it. */
	link: 'Dein Zugangslink gilt weiter. War er auf dem verlorenen Gerät, erneuere ihn oben ebenfalls.',
	confirm: 'Auf allen anderen Geräten abmelden? Auch verbundene Apps verlieren den Zugang.',
	done: 'Erledigt. Alle anderen Geräte müssen sich neu anmelden.',
	failed: 'Das hat gerade nicht geklappt. Versuch es bitte noch einmal.',
	adminHint: 'Zum Beispiel nach einem verlorenen Handy. Beendet auch verbundene Apps und Benachrichtigungen. Der Zugangslink gilt weiter, bis du ihn erneuerst oder sperrst.',
	adminConfirm: (name: string) => `${name} auf allen Geräten abmelden? Auch verbundene Apps und Benachrichtigungen enden.`,
	adminDone: (name: string) => `${name} ist auf allen Geräten abgemeldet.`
};
