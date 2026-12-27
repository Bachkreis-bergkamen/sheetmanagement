import type { Texts } from '../types.ts';

export const concert: Texts['concert'] = {
	/** In the public feed for the orchestra's website (#197). */
	publish: {
		title: 'Website',
		/** What the website still lacks about a concert ahead (#640), as links to the field. */
		gaps: { publish: 'Publish', text: 'Text', textEn: 'English text', admission: 'Admission', programme: 'Programme', time: 'Start time', mail: 'Email to subscribers' },
		missing: (concert: string) => `${concert}: still missing on the website`,
		gapsTitle: 'What the website still lacks',
		gapsLead: 'Tap what is missing to get straight to its field.',
		gapsNone: 'The website has everything about the coming concerts.',
		on: "On the orchestra's website",
		off: "Not on the orchestra's website",
		publish: 'Publish',
		/** Below the switch for a concert ahead (#608). */
		inviteOff: 'Members can then invite friends and family with a ready picture and text.',
		inviteOn: 'Members can invite friends and family at the top of this page.',
		withdraw: 'Withdraw',
		details: 'Text and tickets for the website',
		pieceTexts: 'Show the texts about the pieces',
		pieceTextsHint: 'The background to each piece is then public in the programme for the phone, with its sources. Read it through first.',
		detailsHint: 'All optional. The website shows the language it is being read in.',
		textDe: 'Text (German)',
		textEn: 'Text (English)',
		ticketUrl: 'Link to tickets',
		ticketNoteDe: 'Ticket note (German)',
		ticketNoteEn: 'Ticket note (English)',
		ticketNotePlaceholder: 'e.g. Free admission, donations welcome',
		save: 'Save',
		saved: 'Saved',
		badLink: 'The ticket link must start with https://.'
	},
	openRehearsal: {
		title: 'Open rehearsal',
		on: 'On the website: anyone may drop in',
		off: 'Members only',
		open: 'Invite on the website',
		close: 'Close again',
		hint: 'Day, time, place and the planned pieces are then public under “Mitspielen”. Whoever wants to come signs up there.',
		hintOn: 'Sign-ups reach the orchestra by email. If a youth orchestra joins in, the rehearsal leaves the website by itself.',
		impossible: 'This rehearsal can’t be opened.'
	},
	asVisitor: 'What visitors see',
	map: 'Map',
	openInCalendar: 'In Google Calendar',
	rehearsals: 'Rehearsals',
	addRehearsal: 'Add a rehearsal',
	noRehearsals: 'No rehearsals in the calendar.',
	pastRehearsals: (n: number) => (n === 1 ? '1 past rehearsal' : `${n} past rehearsals`),
	program: 'Programme',
	programEmpty: 'No programme entered yet.',
	programNoSheet: 'Shows once the data is set up.',
	programHint: 'From the “Programme” tab.',
	notInArchive: 'no music in the library',
	archive: 'From the history',
	dateUnknown: 'Date unknown',
	preparesFor: 'Rehearsal for',
	orchestras: {
		over: 'Orchestras',
		all: 'All orchestras',
		change: 'Change',
		save: 'Save',
		hint: 'Only members of a ticked orchestra see the rehearsal and count under “Who’s coming?”.',
		none: 'Please tick at least one orchestra.',
		saved: 'Orchestras saved.'
	},
	sharedFrom: 'Same programme as',
	sharedWith: 'This programme also applies to',
	description: 'Note from the calendar',
	views: { label: 'View', overview: 'Overview', planning: 'Planning' },
	/** The rows of "Planung" that no other text names. */
	areas: { parts: 'Sheet music', websiteAndTickets: 'Website and tickets' },
	lastAttendance: 'Attendance at the last rehearsal'
};
