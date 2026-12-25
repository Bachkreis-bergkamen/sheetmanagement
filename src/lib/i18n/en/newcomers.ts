/** Who asked to play along on the website (#621), /admin/mitspielen. */
export const newcomers = {
	title: 'Requests to join in',
	lead: (days: number) => `Who asked on the website whether they can play along. The full message is in the email. After ${days} days a request disappears here by itself.`,
	/** The link on /admin. */
	link: 'Requests from the website',
	empty: 'No requests from the website right now.',
	open: 'New',
	answered: 'Answered',
	asked: (day: string) => `asked on ${day}`,
	goes: (day: string) => `here until ${day}`,
	answeredOn: (day: string) => `answered on ${day}`,
	reply: 'Reply',
	markAnswered: 'Mark as answered',
	reopen: 'Still open after all',
	invite: 'Create invitation',
	remove: 'Delete',
	confirmRemove: (name: string) => `Delete the request from ${name}?`,
	replySubject: (orchestra: string) => (orchestra ? `Playing with ${orchestra}` : 'Playing with us'),
	replyBody: (name: string) => `Hello ${name},\n\nhow nice that you would like to play with us!\n\n`,
	invited: (name: string) => `The invitation for ${name} is ready. Name, email address and instrument are already filled in.`,
	invitedHint: 'The link works once and for 14 days. It is also under “Members & rights” with the open invitations. The request is done and deleted here.',
	sendInvite: 'Send by email',
	inviteSubject: (orchestra: string) => (orchestra ? `Your invitation: ${orchestra}` : 'Your invitation'),
	inviteBody: (name: string, orchestra: string, link: string) =>
		`Hello ${name},\n\nwelcome${orchestra ? ` to ${orchestra}` : ''}! Use this link to sign up for our app, where you find sheet music and dates:\n\n${link}\n\nThe link works once and for 14 days.`,
	gone: 'This request no longer exists.',
	failed: 'That didn’t work just now. Please try again.'
};
