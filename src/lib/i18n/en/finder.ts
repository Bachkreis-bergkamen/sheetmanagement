import type { Texts } from '../types.ts';

/**
 * What the quick search (Ctrl+K) knows besides the menu's pages: names for what sits inside a
 * page, and the other words people look for it with. Only the server reads these.
 */
export const finder: Texts['finder'] = {
	/** Titles of their own; everything else is named like on its page. */
	titles: {
		practiceTools: 'Metronome & tuner',
		instrument: 'Your instrument',
		look: 'Colours & text size',
		signOut: 'Sign out',
		idea: 'Suggest an idea for the app',
		orchestraFeatures: 'Turn features on and off',
		data: 'Data & backup',
		status: 'App status'
	},
	/** Under a hit that has no page of its own. */
	inParts: 'In every part you open',
	/** Other words for each feature. */
	words: {
		ownScores: 'imslp own import add upload pdf concerto solo petrucci',
		random: 'surprise shuffle dice sight reading',
		practiceTools: 'a 440 pitch drone bpm tempo beat click',
		answerDates: 'accept decline sign up absent away holiday sick',
		scanWish: 'missing parts sheet music upload',
		yourYear: 'look back review wrapped statistics',
		addPhotos: 'pictures upload album video recording',
		idea: 'feature request improvement app bug feedback report suggest',
		todo: 'tasks open to-do',
		install: 'phone home screen download iphone android',
		instrument: 'instruments part orchestra name change status pause',
		notifications: 'push reminders phone',
		mail: 'mail notifications unsubscribe',
		feed: 'subscribe subscription google apple outlook ical ics sync',
		photoConsent: 'consent pictures permission video',
		look: 'dark mode light theme bigger readable',
		tour: 'help guide introduction tutorial',
		forest: 'trees together goal hours cat',
		buddies: 'mentor new members help welcome',
		practiceTime: 'practice tree minutes hours',
		myData: 'export gdpr download',
		password: 'sign in login change',
		accessLink: 'sign in login device link',
		signOut: 'logout log out account switch',
		everywhere: 'lost phone stolen end session log out everywhere',
		apps: 'ai mcp claude chatgpt assistant connect',
		newcomers: 'requests interested new website applicants invite',
		orchestraSwitch: 'move up school year change many a orchestra b orchestra',
		newPiece: 'add enter create piece library work',
		titlePages: 'composer arranger title page read assistant ai',
		partSplits: 'percussion split pdf cut separate files',
		detailReview: 'complete details gaps composer genre duration wikidata',
		composerTidy: 'composer spelling unify genre fill in names tidy',
		seasonReport: 'annual report meeting statistics',
		approveStories: 'stories memories former members website approval',
		approvePhotos: 'pictures approval review',
		organise: 'organisers admin lead',
		invite: 'invitation link new member add',
		sectional: 'sectional section rehearsal arrange meet',
		addDate: 'dates rehearsal concert create new add',
		orchestraFeatures: 'modules turn on off switch',
		data: 'database backup set up drive',
		status: 'errors system version storage google mail account',
		privacy: 'gdpr data protection',
		terms: 'rules'
	},
	/** Other words for the menu's pages, by address. */
	pages: {
		'/meine-noten': 'parts part sheet music programme offline',
		'/kalender': 'dates date rehearsals concerts',
		'/stuecke': 'pieces sheet music scores',
		'/ueben': 'practise drills note reading keys intervals rhythm ear training scales sight reading transposing quiz badges',
		'/chronik': 'history past concerts statistics',
		'/wuensche': 'suggest pieces ideas',
		'/termine': 'poll vote doodle find date',
		'/fahrten': 'travel trip rehearsal weekend packing list rooms',
		'/fotos': 'pictures album videos',
		'/kummerkasten': 'anonymous message worries complaint problem',
		'/profil': 'account settings',
		'/meldungen': 'errors problems scanning team',
		'/fehlende-stimmen': 'gaps scanning',
		'/stuecke/angaben': 'instrumentation composer duration',
		'/namen': 'rename drive files',
		'/leihmaterial': 'rented publisher return',
		'/ensembles': 'choir choirs orchestras partners',
		'/admin': 'roles rights access invite',
		'/eltern/mitteilungen': 'parents inform message',
		'/leihinstrumente': 'lend violin cello inventory',
		'/dienste': 'jobs helpers set-up shifts',
		'/website': 'homepage texts edit',
		'/fotoerlaubnis': 'consent pictures',
		'/ueben/stand': 'practice progress teachers',
		'/einstellungen': 'logo colour style name features'
	}
};
