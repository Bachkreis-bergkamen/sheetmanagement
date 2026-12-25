/** Emails about the next concert for people who asked for them on the website: what the organisers see, and the mails themselves. */
export const audience = {
	title: 'Mail an Interessierte',
	subscribers: (n: number) => (n === 1 ? 'Eine Person möchte per E-Mail von Konzerten hören.' : `${n} Menschen möchten per E-Mail von Konzerten hören.`),
	nobody: 'Noch hat sich niemand auf der Website für Konzert-Mails eingetragen.',
	closed: 'Verschicken geht, sobald alle die Website ohne Passwort öffnen können. Vorher würden die Links in der Mail ins Leere führen.',
	noMail: 'Zum Verschicken muss erst ein E-Mail-Konto verbunden sein (unter „Einstellungen“).',
	tooEarly: (day: string) => `Verschicken kannst du sie ab dem ${day}, also vier Wochen vorher. Am besten passen zwei Wochen.`,
	hint: 'Es gibt nur eine Mail je Konzert. Sie entsteht aus dem, was auf der Website steht. Lies sie vorher einmal durch.',
	preview: 'Mail ansehen',
	english: 'Englische Fassung',
	send: (n: number) => (n === 1 ? 'An eine Person schicken' : `An ${n} Menschen schicken`),
	confirmSend: (n: number) => `Diese Mail jetzt an ${n === 1 ? 'eine Person' : `${n} Menschen`} schicken? Das lässt sich nicht zurückholen.`,
	released: (day: string, n: number) => `Am ${day} an ${n === 1 ? 'eine Person' : `${n} Menschen`} freigegeben.`,
	waiting: (n: number) => (n === 1 ? 'Eine Mail ist noch unterwegs.' : `${n} Mails sind noch unterwegs. Sie gehen nach und nach raus.`),
	notNow: 'Diese Mail lässt sich gerade nicht verschicken. Bitte lade die Seite neu.',
	job: (sent: number, failed: number) => `${sent} verschickt${failed ? `, ${failed} nicht` : ''}.`,
	jobNothing: 'Nichts zu verschicken.',
	mail: {
		confirmSubject: (orchestra: string) => `Konzert-Mails von ${orchestra}: bitte bestätigen`,
		confirmLead: 'Ja, schickt mir Konzert-Mails:',
		confirmButton: 'Ja, schickt mir Konzert-Mails',
		confirmBody: (orchestra: string, link: string) =>
			`Hallo,\n\njemand hat diese Adresse auf unserer Website für Konzert-Mails eingetragen. Warst du das, dann bestätige es bitte:\n\n${audience.mail.confirmLead}\n${link}\n\nDu bekommst eine Mail vor jedem Konzert, sonst nichts. Warst du es nicht, brauchst du nichts zu tun. Dann löschen wir die Adresse nach einer Woche.\n\nViele Grüße\n${orchestra}`,
		subject: (concert: string, day: string) => `${concert} am ${day}`,
		hello: 'Hallo,',
		invite: (orchestra: string) => `bald ist es so weit: ${orchestra} lädt zum nächsten Konzert ein.`,
		time: (time: string) => `${time} Uhr`,
		with: 'Mit',
		programme: 'Auf dem Programm',
		admission: 'Eintritt',
		more: 'Mehr zum Konzert:',
		button: 'Zum Konzert',
		bye: (orchestra: string) => `Wir freuen uns auf dich!\n${orchestra}`,
		leave: (link: string) => `Du bekommst diese Mail, weil du dich auf unserer Website dafür eingetragen hast.\nAbmelden: ${link}`
	}
};
