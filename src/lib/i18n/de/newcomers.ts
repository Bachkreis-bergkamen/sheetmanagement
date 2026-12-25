/** Who asked to play along on the website (#621), /admin/mitspielen. */
export const newcomers = {
	title: 'Mitspiel-Anfragen',
	lead: (days: number) => `Wer auf der Website gefragt hat, ob Mitspielen möglich ist. Die ganze Nachricht steht in der E-Mail. Nach ${days} Tagen verschwindet eine Anfrage hier von selbst.`,
	/** The link on /admin. */
	link: 'Anfragen von der Website',
	empty: 'Gerade keine Anfragen von der Website.',
	open: 'Neu',
	answered: 'Beantwortet',
	asked: (day: string) => `gefragt am ${day}`,
	goes: (day: string) => `hier bis ${day}`,
	answeredOn: (day: string) => `beantwortet am ${day}`,
	reply: 'Antworten',
	markAnswered: 'Ist beantwortet',
	reopen: 'Doch noch offen',
	invite: 'Einladung erstellen',
	remove: 'Löschen',
	confirmRemove: (name: string) => `Anfrage von ${name} löschen?`,
	replySubject: (orchestra: string) => (orchestra ? `Mitspielen bei ${orchestra}` : 'Mitspielen'),
	replyBody: (name: string) => `Hallo ${name},\n\nschön, dass du mitspielen möchtest!\n\n`,
	invited: (name: string) => `Die Einladung für ${name} ist fertig. Name, E-Mail-Adresse und Instrument sind schon eingetragen.`,
	invitedHint: 'Der Link gilt einmal und 14 Tage. Er steht auch unter „Mitglieder & Rechte“ bei den offenen Einladungen. Die Anfrage ist damit erledigt und hier gelöscht.',
	sendInvite: 'Per E-Mail schicken',
	inviteSubject: (orchestra: string) => (orchestra ? `Deine Einladung: ${orchestra}` : 'Deine Einladung'),
	inviteBody: (name: string, orchestra: string, link: string) =>
		`Hallo ${name},\n\nwillkommen${orchestra ? ` bei ${orchestra}` : ''}! Mit diesem Link meldest du dich in unserer App an. Dort findest du Noten und Termine:\n\n${link}\n\nDer Link gilt einmal und 14 Tage.`,
	gone: 'Diese Anfrage gibt es nicht mehr.',
	failed: 'Das hat gerade nicht geklappt. Bitte versuch es noch einmal.'
};
