import type { Texts } from '../types.ts';

export const piece: Texts['piece'] = {
	details: 'Details',
	/** The member's own parts at the top of the page (#216). */
	yourPart: (part: string) => `Your part: ${part}`,
	alsoPart: (part: string) => `Also: ${part}`,
	yours: 'yours',
	reportedMissing: 'Reported missing',
	reportedMissingHint: 'Reported but not confirmed yet. Once confirmed, there is a placeholder in the folder.',
	folder: 'Drive folder',
	editShort: 'Edit',
	/** The organisers' pages of a piece, as tabs. */
	tabs: { label: 'Edit piece', details: 'Details', music: 'Sheet music', print: 'Print' },
	/** Over the one card with all parts. */
	partsTitle: 'Parts',
	flex: {
		key: 'Key',
		all: 'All',
		wish: (n: number, key: string) => `Upload or ask for part ${n} in ${key}`,
		voice: (n: number) => `Part ${n}`,
		elsewhere: (key: string, keys: string[]) => `not in ${key}, only in ${keys.join(', ').replace(/, (?=[^,]*$)/, ' and ')}`
	},
	/** Opens the other parts, for whoever has one of their own. */
	allParts: (n: number) => (n === 1 ? 'All parts (1)' : `Show all ${n} parts`),
	/** The page's tabs, one subject at a time. */
	views: { label: 'Parts of the page', music: 'Music', about: 'About', concerts: 'Concerts' },
	listen: 'Listen',
	/** After the part count in the banner. */
	lasts: (length: string) => `${length} min`,
	upcoming: 'Coming up',
	recording: 'Recording',
	recordings: 'Recordings',
	/** The chips choosing a movement or version of the Hörbeispiel. */
	recordingChoice: 'Movement or version',
	/** Under the Hörbeispiele: all movements together. */
	recordingsTotal: (length: string) => `${length} in all`,
	recordingLength: (length: string) => `Length ${length}`,
	saved: 'Saved.',
	groups: {
		featured: 'Score & solo',
		holz: 'Woodwind',
		blech: 'Brass',
		schlagwerk: 'Percussion',
		tasten: 'Keyboards & harp',
		gesang: 'Voices',
		streicher: 'Strings',
		sonstige: 'Parts for everyone',
		other: 'Other files'
	},
	partStatus: {
		ok: '',
		missing: 'missing',
		empty: 'empty',
		incomplete: 'pages missing'
	},
	missingSummary: (n: number) =>
		n === 1 ? '1 part is missing, empty or missing pages.' : `${n} parts are missing, empty or missing pages.`,
	playedAt: 'Played at',
	sections: 'Versions',
	playedBadge: 'played',
	sectionHint: {
		played: 'The parts that are played.',
		complete: 'The complete work, for reference.',
		movement: '',
		other: ''
	},
	sectionFolder: 'This folder in Google Drive',
	otherVersions: 'Other versions of this work',
	moreBy: (composer: string) => `More works by ${composer}`,
	/** A medley's songs, from "Contents". */
	contents: 'Contents',
	allSongs: (n: number) => `Show all ${n} titles`,
	/** On a medley without songs, for whoever keeps the entries. */
	addContents: 'Add the contents',
	/** Opens the rest of a shortened composer line. */
	allComposers: (n: number) => `all ${n} composers`,
	/** "More works by …" for a medley: by any of its composers. */
	moreByAny: 'More works by these composers',
	again: 'Play again',
	againHint: "Tells programme planning you'd like to play this piece again. Click again to take it back.",
	againPlanned: 'Earmarked for a programme.',
	allBy: (composer: string) => `All works by ${composer}`,
	playedAtNone: 'Not entered for any concert yet.',
	playedAtNoSheet: 'Shows once the data is set up.',
	noMusic: 'No music in the library, only entered in the app.',
	info: {
		duration: 'Duration',
		publisher: 'Publisher',
		arranger: 'Arrangement',
		genre: 'Genre',
		difficulty: 'Difficulty',
		reviewedAt: 'Checked on',
		notes: 'Note'
	},
	driveHint: 'Opens in Google Drive (needs access to the music folder).',
	portrait: (name: string) => `Portrait of ${name}`,
	portraitCredit: 'Wikimedia Commons',
	picture: 'Image',
	/** Names author and licence, as the free licences ask for it. */
	pictureCredit: (author: string | undefined, licence: string | undefined) => [author, licence, 'Wikimedia Commons'].filter(Boolean).join(', '),
	filmPicture: (film: string) => `Picture for the film ${film}`,
	musicalPicture: (musical: string) => `Picture for the musical ${musical}`,
	bandPicture: (band: string) => `Logo of ${band}`,
	iconCredit: 'Iconify'
};
