import type { Texts } from '../types.ts';

export const setup: Texts['setup'] = {
	title: 'Data',
	lead: 'What you maintain lives in the app’s database (D1): pieces, concerts, programmes, members, rights, sign-ups, loans, notes and settings.',
	tabs: 'Areas',
	present: 'there',
	absent: 'missing',
	off: 'not needed, turned off',
	ready: 'All set up. New pieces from Drive and concerts from the calendar are added automatically.',
	run: 'Set up now',
	rerun: 'Check again',
	safe: 'Only missing areas are added. Existing entries stay as they are.',
	done: 'Done.',
	created: (tabs: string) => `Created: ${tabs}.`,
	database: (migrations: string) => `Database: applied ${migrations}.`,
	problems: 'Notes on the data',
	problem: {
		'missing-column': 'Column missing',
		'duplicate-piece': 'Piece twice',
		'duplicate-concert': 'Concert twice',
		'unknown-piece': 'Piece not in “Pieces”',
		'unknown-concert': 'Concert not in “Concerts”',
		'ambiguous-concert': 'Several concerts have this name: please add the date, e.g. “Christmas concert (21.12.1957)”',
		'bad-date': "Date can't be read",
		'duplicate-member': 'Member twice',
		'unknown-right': 'Unknown right'
	},
	row: (n: number) => `Row ${n}`,
	counts: (pieces: number, concerts: number, entries: number) => `${pieces} pieces · ${concerts} concerts · ${entries} programme entries`
};
