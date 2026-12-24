import type { Texts } from '../types.ts';

/** What the reminder and check jobs send and report (#157, #144, #159). */
export const reminders: Texts['reminders'] = {
	pushOff: 'Neither notifications nor email are set up.',
	quiet: 'Night time, nothing sent.',
	noDevices: 'Nobody has allowed notifications yet, and no email account is connected.',
	noCalendar: "The calendar couldn't be loaded.",
	nothing: 'Nothing to remind.',
	byMail: (n: number) => `${n} of them by email.`,
	notReached: (n: number) => `${n} not delivered, trying again next time.`,
	sent: (n: number, left: number) => `${n === 1 ? '1 reminder' : `${n} reminders`} sent${left ? `, ${left} next time` : ''}.`,
	signupTitle: (event: string) => `${event}: are you coming?`,
	signupBody: (when: string) => `${when}. You haven't answered yet.`,
	/** A date people said yes to moved, changed place or is gone (#594). */
	changed: {
		moved: (event: string) => `Moved: ${event}`,
		place: (event: string) => `New place: ${event}`,
		off: (event: string) => `Called off: ${event}`
	},
	changedBody: (now: string, before: string, again: boolean) => `Now: ${now}\nBefore: ${before}\n${again ? 'Please answer again for the new date.' : "Doesn't suit you any more? Then change your answer."}`,
	offBody: (before: string) => `This date isn't happening: ${before}`,
	/** The afternoon before a concert (#578). */
	eveTitle: (event: string) => `Tomorrow: ${event}`,
	loanDueTitle: (piece: string) => `Return ${piece} soon`,
	loanOverdueTitle: (piece: string) => `${piece} is overdue`,
	loanBody: (from: string, due: string) => `Rented music${from ? ` from ${from}` : ''}, due back by ${due}.`,
	instrumentDueTitle: (instrument: string) => `Return ${instrument} soon`,
	instrumentOverdueTitle: (instrument: string) => `${instrument} is overdue`,
	instrumentOwnBody: (due: string) => `The instrument you borrowed, due back by ${due}. If you need it longer, ask in your profile.`,
	instrumentCheckTitle: (name: string) => `${name}: check-up due`,
	instrumentCheckBody: (due: string) => `Planned for ${due}.`,
	instrumentKeeperBody: (who: string, due: string) => `Lent to ${who}, due back by ${due}.`,
	checkOk: 'Archive, calendar and email reachable.',
	checkFailed: (names: string) => `Not reachable: ${names}.`,
	checkFailedTitle: 'Connection to Google broken',
	checkFailedBody: (what: string) => `Not reachable: ${what}. More on the status page.`,
	checkOkTitle: 'Connection to Google working again',
	checkOkBody: 'Archive, calendar and email are reachable again.',
	checkMail: 'sending email',
	checkMailRevoked: 'Google ended the connection, please connect it again',
	maintainersTold: (n: number) => (n === 1 ? '1 maintainer notified.' : `${n} maintainers notified.`),
	errorsNone: 'No new errors.',
	errorsNew: (n: number) => (n === 1 ? '1 new kind of error.' : `${n} new kinds of errors.`),
	errorsTitle: (n: number) => (n === 1 ? 'A new error in the app' : `${n} new errors in the app`),
	errorsBody: (place: string, message: string, more: number) => `${place}: ${message}${more ? ` and ${more} more` : ''}. More on the status page.`
};
