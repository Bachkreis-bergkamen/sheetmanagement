/** The mail that brings a message from the orchestra's website, and what can go wrong with it. */
export const websiteMessage = {
	subject: (subject: string) => `[Website] ${subject}`,
	body: (name: string, email: string, text: string) =>
		`${name} <${email}> hat über das Formular auf der Website geschrieben. „Antworten“ geht direkt an diese Adresse; geprüft ist sie nicht.\n\n${text}`,
	/** For the error log: which form, never what was in it. */
	lost: (topic: 'kontakt' | 'mitgliedschaft') => (topic === 'mitgliedschaft' ? 'Eine Beitrittserklärung von der Website konnte nicht verschickt werden' : 'Eine Nachricht von der Website konnte nicht verschickt werden'),
	problems: {
		name: 'Bitte gib deinen Namen an.',
		email: 'Bitte gib eine gültige E-Mail-Adresse an.',
		message: 'Bitte schreib eine Nachricht mit höchstens 5000 Zeichen.',
		file: 'Diese Datei wird nicht angenommen.',
		rate: 'Zu viele Nachrichten in kurzer Zeit. Versuch es später noch einmal.',
		unavailable: 'Die Nachricht konnte gerade nicht verschickt werden.'
	}
} as const;
