import type { Texts } from '../types.ts';

export const nav: Texts['nav'] = {
	/** Shown after the orchestra's short name in the header. */
	appName: 'Music library',
	beta: 'Beta',
	betaNote: 'Preview: the app is still being built. Please report bugs and wishes.',
	home: 'Overview',
	pieces: 'Library',
	concerts: 'Calendar',
	myParts: 'My parts',
	wishes: 'Wishes',
	reports: 'Reports',
	loans: 'Rentals',
	lending: 'Instrument loans',
	duties: 'Duties',
	ensembles: 'Ensembles',
	website: 'Website',
	kummer: 'Suggestion box',
	parents: 'Parents',
	parentMessages: 'Messages',
	parentNotices: 'Notices to parents',
	photos: 'Photo consent',
	drillsOverview: 'Practice overview',
	gaps: 'Missing parts',
	naming: 'File names',
	admin: 'Members & rights',
	settings: 'Settings',
	polls: 'Date polls',
	trips: 'Trips',
	album: 'Photos',
	more: 'More',
	profile: 'Profile',
	details: 'Complete details',
	chronicle: 'History',
	drills: 'Practice room',
	/** What a page is for, under its name in the "Mehr" menu. */
	about: {
		'/stuecke': 'Every piece with every part',
		'/ueben': 'Small exercises for every day',
		'/chronik': 'Every concert since the beginning',
		'/wuensche': 'Suggest pieces and ideas',
		'/termine': 'Find a date together',
		'/fahrten': 'Sign up, the plan and what to pack',
		'/fotos': 'Pictures and memories',
		'/kummerkasten': 'Write to the leaders anonymously',
		'/eltern': 'Everything about your children'
	} as Record<string, string>,
	menu: 'All pages',
	close: 'Close menu',
	crumbs: 'Breadcrumbs',
	groups: { musik: 'Rehearsals & music', mitmachen: 'Take part', pflege: 'Music upkeep', mitglieder: 'Members', verwaltung: 'Orchestra & app', eltern: 'Parents' },
	/** The organisers' area in the tab bar, the header and "Mehr" (#185). */
	organise: 'Admin',
	/** After a tab's count, for screen readers: "Reports 1 open". */
	open: 'open',
	skip: 'Skip to content',
	main: 'Main navigation'
};
