/** Links for people helping out at one concert (#620): on its Bestuhlungsplan, and the page the link opens. */
export const standIns = {
	title: 'Links für Aushilfen',
	lead: 'Mit dem Link sieht die Person ohne Anmeldung dieses Konzert, seine Proben, das Programm und nur die eigenen Noten. Er endet mit dem Konzerttag; am Tag danach wird der Name hier gelöscht.',
	/** While nobody has been put down by hand. */
	none: 'Trag die Aushilfe oben ein, dann kannst du hier einen Link erstellen.',
	create: 'Link erstellen',
	copy: 'Kopieren',
	copied: 'Kopiert',
	send: 'Per E-Mail schicken',
	block: 'Link sperren',
	confirmBlock: (name: string) => `Den Link von ${name} sperren? Er funktioniert dann sofort nicht mehr.`,
	gone: 'Diese Person steht nicht mehr auf dem Plan.',
	mailSubject: (concert: string) => `${concert}: alles für dich`,
	mailBody: (name: string, concert: string, url: string) => `Hallo ${name},\n\nschön, dass du bei „${concert}“ aushilfst! Unter diesem Link findest du Termine, Ort, Programm und deine Noten:\n\n${url}\n\nDer Link ist nur für dich, bitte gib ihn nicht weiter.\n\nViele Grüße`,
	/** The page itself. */
	hello: (name: string) => `Hallo ${name}, schön, dass du dabei bist!`,
	youPlay: (part: string) => `Du spielst ${part}.`,
	concert: 'Das Konzert',
	rehearsals: 'Proben',
	pieces: 'Geprobt wird',
	program: 'Programm und deine Noten',
	noProgram: 'Das Programm steht noch nicht fest. Schau später noch einmal vorbei.',
	noPart: 'Hier gibt es keine Stimme für dich.',
	privacy: 'Der Link ist nur für dich und endet mit dem Konzerttag. Danach wird dein Name gelöscht.',
	ended: 'Dieser Link gilt nicht mehr. Frag bitte bei der Person nach, die ihn dir geschickt hat.',
	endedTitle: 'Link abgelaufen'
} as const;
