import type { Texts } from '../types.ts';

/** A concert's seating plan from its sign-ups: who sits where, and what's still empty. */
export const bestuhlung: Texts['bestuhlung'] = {
	title: 'Seating',
	pageTitle: (concert: string) => `Seating: ${concert}`,
	link: 'Seating plan',
	lead: 'From the sign-ups. Empty, ringed chairs are needed by the programme, but nobody has signed up for them.',
	withMaybe: 'Include “maybe”',
	conductor: 'Conductor',
	conductorShort: 'Cond.',
	maybe: 'maybe',
	empty: 'nobody',
	emptyChair: (part: string) => `${part}: nobody signed up`,
	roster: 'By section',
	stand: (n: number) => `Stand ${n}`,
	summary: (yes: number, maybe: number, empty: number, free: number) => [`${yes} coming`, maybe && `${maybe} maybe`, empty && `${empty} ${empty === 1 ? 'chair' : 'chairs'} empty`, free && `${free} kept free`].filter(Boolean).join(' · '),
	noInstrument: (names: string) => `Coming without an instrument: ${names}`,
	open: (n: number) => `${n} ${n === 1 ? 'member hasn’t' : 'members haven’t'} answered yet.`,
	nobody: 'No sign-ups yet. As soon as someone says yes, the plan appears here.',
	notSetUp: 'Sign-ups: not in the data yet. Please choose “Set up now” under Settings → Data once.',
	print: 'Print',
	addPerson: 'Add a name',
	addPersonLead: 'For extras, or answers that didn’t come through the app.',
	name: 'Name',
	instrument: 'Instrument',
	part: 'Part',
	add: 'Add',
	manual: 'added',
	remove: (what: string) => `Remove ${what}`,
	addFree: 'Free chair',
	free: 'kept free',
	/** Who could take an empty chair (#616). */
	stepIn: {
		title: (part: string) => `Who could step in: ${part}`,
		ask: 'Who could step in?',
		lead: 'Everyone who hasn’t said yes or no. Tap someone for a ready message; you send it yourself.',
		none: 'Nobody who plays this instrument is still open.',
		family: (group: string, n: number) => `Others: ${group} (${n})`,
		maybe: 'said “maybe”',
		open: 'hasn’t answered yet',
		other: (orchestras: string) => (orchestras ? `plays in ${orchestras}` : 'plays in another orchestra'),
		copy: 'Copy',
		copied: 'Copied',
		close: 'Close',
		message: (about: { name: string; part: string; title: string; when: string; place?: string; program: string[] }) =>
			[
				`Hello ${about.name}, we’re still missing ${about.part} for “${about.title}”. Would you have the time to step in?`,
				`${about.when}${about.place ? `, ${about.place}` : ''}`,
				about.program.length ? `Programme: ${about.program.join(', ')}` : '',
				'You can answer here:'
			]
				.filter(Boolean)
				.join('\n')
	},
	moveUp: 'Move forward',
	moveDown: 'Move back',
	invalid: 'That couldn’t be added. Please give a name and an instrument.',
	failed: 'Couldn’t be saved just now. Please try again.'
};
