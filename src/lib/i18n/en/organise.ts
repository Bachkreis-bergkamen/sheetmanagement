import type { Texts } from '../types.ts';

export const organise: Texts['organise'] = {
	title: 'Admin',
	all: (n: number) => `Show all ${n}`,
	next: 'Coming up',
	noDates: 'No dates in the calendar.',
	answers: { yes: (n: number) => `${n} coming`, maybe: (n: number) => `${n} maybe`, no: (n: number) => `${n} not coming` },
	tools: { programme: 'Programme', rehearsalPlan: 'Rehearsal plan', attendance: 'Attendance', seating: 'Seating', duties: 'Duties', tickets: 'Tickets' },
	wishes: (n: number) => (n === 1 ? '1 piece wish' : `${n} piece wishes`),
	shortcuts: 'Quick add',
	shortcut: { invite: 'Invite a member', date: 'Add a date', notice: 'Tell the parents' }
};
