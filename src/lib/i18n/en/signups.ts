import type { Texts } from '../types.ts';

export const signups: Texts['signups'] = {
	title: 'Sign-up',
	question: 'Are you coming?',
	answers: { yes: "I'm coming", maybe: 'Maybe', no: "I can't" } as Record<string, string>,
	answerValues: { yes: 'Yes', maybe: 'Maybe', no: 'No' } as Record<string, string>,
	yourAnswer: 'Your answer',
	/** On the start page, after the short line "You're coming" (#214): shows the buttons again. */
	change: 'change',
	status: { yes: "You're coming", maybe: 'Maybe', no: "Can't come", open: 'Not answered' } as Record<string, string>,
	/** "Answer several" (#569): every date ahead on one page. */
	many: {
		title: 'Answer your dates',
		lead: 'Every date ahead at a glance. Nothing is saved until you press the button below.',
		link: 'Answer several',
		waiting: (n: number) => `${n} ${n === 1 ? 'date is' : 'dates are'} waiting for your answer`,
		allYes: 'Say yes to all open ones',
		away: "I'm away for a while",
		awayHint: 'Sets every date in that time to “I can’t come”, including the first and last day.',
		from: 'From',
		to: 'Until',
		setAway: 'Mark as away',
		set: (n: number) => (n === 0 ? 'There is no date in that time.' : `${n} ${n === 1 ? 'date' : 'dates'} filled in, not saved yet.`),
		save: (n: number) => (n === 0 ? 'Save answers' : `Save ${n} ${n === 1 ? 'answer' : 'answers'}`),
		saved: (n: number) => (n === 1 ? 'One answer is saved.' : `${n} answers are saved.`),
		nothing: 'Nothing has changed.',
		none: 'There are no dates coming up.',
		back: 'To the calendar'
	},
	instrument: 'Instrument for this date',
	ownInstrument: (instrument: string) => (instrument ? `as on your profile (${instrument})` : 'as on your profile'),
	comment: 'Comment (optional)',
	commentHint: "e.g. I'll be late",
	details: 'Change instrument or comment',
	save: 'Save',
	saved: 'Saved.',
	withdraw: 'Withdraw answer',
	signInNeeded: 'Please sign in to say yes or no.',
	notSetUp: 'Sign-ups: not in the data yet. Please choose “Set up now” under Settings → Data once.',
	failed: "Your answer couldn't be saved just now. Please try again.",
	queued: "Kept on this device. It's sent as soon as you're back online.",
	gone: "This date doesn't exist (any more) or is over.",
	coverage: 'Instrumentation',
	byPart: 'Split by part',
	summary: (yes: number, maybe: number, no: number, open: number) =>
		[`${yes} yes`, maybe && `${maybe} maybe`, no && `${no} no`, open && `${open} open`].filter(Boolean).join(' · '),
	uncovered: 'nobody',
	noInstrument: 'No instrument',
	kinds: { yes: 'coming', maybe: 'maybe', no: "can't come", open: 'open' } as Record<string, string>,
	comments: 'Comments',
	noOne: 'No answers yet and no members with an instrument.'
};
