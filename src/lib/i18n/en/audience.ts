/** Emails about the next concert for people who asked for them on the website: what the organisers see, and the mails themselves. */
export const audience = {
	title: 'Email to subscribers',
	subscribers: (n: number) => (n === 1 ? 'One person would like to hear about concerts by email.' : `${n} people would like to hear about concerts by email.`),
	nobody: 'Nobody has signed up for concert emails on the website yet.',
	closed: 'You can send it once everyone can open the website without a password. Before that, the links in the email would lead nowhere.',
	noMail: 'An email account has to be connected first (under “Settings”).',
	tooEarly: (day: string) => `You can send it from ${day}, four weeks ahead. Two weeks ahead works best.`,
	hint: 'There is only one email per concert. It is made from what the website shows. Please read it through first.',
	preview: 'See the email',
	english: 'English version',
	send: (n: number) => (n === 1 ? 'Send to one person' : `Send to ${n} people`),
	confirmSend: (n: number) => `Send this email to ${n === 1 ? 'one person' : `${n} people`} now? It can’t be taken back.`,
	released: (day: string, n: number) => `Released on ${day} for ${n === 1 ? 'one person' : `${n} people`}.`,
	waiting: (n: number) => (n === 1 ? 'One email is still on its way.' : `${n} emails are still on their way. They go out bit by bit.`),
	notNow: 'This email can’t be sent right now. Please reload the page.',
	job: (sent: number, failed: number) => `${sent} sent${failed ? `, ${failed} not` : ''}.`,
	jobNothing: 'Nothing to send.',
	mail: {
		confirmSubject: (orchestra: string) => `Concert emails from ${orchestra}: please confirm`,
		confirmLead: 'Yes, send me concert emails:',
		confirmButton: 'Yes, send me concert emails',
		confirmBody: (orchestra: string, link: string) =>
			`Hello,\n\nsomeone entered this address for concert emails on our website. If that was you, please confirm it:\n\n${audience.mail.confirmLead}\n${link}\n\nYou get one email before each concert and nothing else. If it wasn’t you, there is nothing to do. We delete the address after a week.\n\nKind regards\n${orchestra}`,
		subject: (concert: string, day: string) => `${concert} on ${day}`,
		hello: 'Hello,',
		invite: (orchestra: string) => `it won’t be long now: ${orchestra} invites you to its next concert.`,
		time: (time: string) => `${time}`,
		with: 'With',
		programme: 'On the programme',
		admission: 'Admission',
		more: 'More about the concert:',
		button: 'See the concert',
		bye: (orchestra: string) => `We look forward to seeing you!\n${orchestra}`,
		leave: (link: string) => `You get this email because you signed up for it on our website.\nUnsubscribe: ${link}`
	}
};
