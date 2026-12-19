import type { Texts } from '../types.ts';

/** A concert's seating plan from its sign-ups: who sits where, and what's still empty. */
export const bestuhlung: Texts['bestuhlung'] = {
	title: 'Seating',
	pageTitle: (concert: string) => `Seating: ${concert}`,
	link: 'Seating plan',
	lead: 'From the sign-ups, in the app and straight in the sheet. Empty, ringed chairs are needed by the programme, but nobody has signed up for them.',
	withMaybe: 'Include “maybe”',
	conductor: 'Conductor',
	conductorShort: 'Cond.',
	maybe: 'maybe',
	empty: 'nobody',
	emptyChair: (part: string) => `${part}: nobody signed up`,
	roster: 'By section',
	stand: (n: number) => `Stand ${n}`,
	summary: (yes: number, maybe: number, empty: number) => [`${yes} coming`, maybe && `${maybe} maybe`, empty && `${empty} ${empty === 1 ? 'chair' : 'chairs'} empty`].filter(Boolean).join(' · '),
	noInstrument: (names: string) => `Coming without an instrument: ${names}`,
	open: (n: number) => `${n} ${n === 1 ? 'member hasn’t' : 'members haven’t'} answered yet.`,
	nobody: 'No sign-ups yet. As soon as someone says yes, the plan appears here.',
	notSetUp: 'Sign-ups: not in the sheet yet. Please run “Set up sheet” once.',
	print: 'Print'
};
