import { FULL_GROWN_AGE, type Species, type TreeStage } from '#lib/practice/practice.ts';
import type { Texts } from '../types.ts';

/** Each kind of fruit tree, and its fruit after "with". */
const enSpecies: Record<Species, { tree: string; fruit: string }> = {
	apple: { tree: 'Apple tree', fruit: 'apples' },
	cherry: { tree: 'Cherry tree', fruit: 'cherries' },
	pear: { tree: 'Pear tree', fruit: 'pears' },
	plum: { tree: 'Plum tree', fruit: 'plums' },
	quince: { tree: 'Quince tree', fruit: 'quinces' },
	walnut: { tree: 'Walnut tree', fruit: 'walnuts' }
};

export const practice: Texts['practice'] = {
	title: 'Practice time',
	lead: 'How long you had your instrument’s parts open, by week and month, and a tree that grows with it.',
	private: 'Only you can see your practice time: not the admins, not other members, not in any report.',
	how: 'It counts while a part of your instrument from “My parts” is open in the app and the page is visible. After 20 minutes without a tap, scroll or key it pauses; one opening counts for at most 3 hours, one day for at most 12. Rounds in the practice room count too, with the time you spend answering. Parts opened in Drive or on paper don’t count.',
	question: 'Would you like to record your practice time?',
	turnOn: 'Record practice time',
	turnOff: 'Stop recording',
	on: 'Recording while a part from “My parts” is open in the practice view.',
	off: 'Off. Your time so far stays until you delete it.',
	delete: 'Delete recorded time',
	confirmDelete: 'Delete all your recorded practice time? This can’t be undone; the tree starts again as a seed.',
	deleted: 'Deleted.',
	failed: 'That didn’t work. Please try again in a moment.',
	week: 'Week',
	month: 'Month',
	view: 'Period',
	earlier: 'Earlier',
	later: 'Later',
	thisWeek: 'This week',
	thisMonth: 'This month',
	total: (duration: string) => `Total ${duration}`,
	perDay: (day: string, duration: string) => `${day}: ${duration}`,
	nothing: 'No practice time in this period yet.',
	duration: (seconds: number) => {
		const minutes = Math.floor(seconds / 60);
		const hours = Math.floor(minutes / 60);
		return hours ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
	},
	tree: {
		title: 'Your tree',
		/** The stage's name: each early stage in three steps, then the fruit tree with its rings. */
		name: (stage: TreeStage) => {
			const tree = enSpecies[stage.species];
			if (stage.kind !== 'tree') {
				const base = { seed: ['Seed', 'Swelling seed', 'Sprouting seed'], seedling: ['Seedling', 'Seedling with four leaves', 'Sturdy seedling'], sapling: ['Small tree', 'Small tree with branches', 'Young tree'] }[stage.kind][stage.step];
				return stage.grove ? `${base} · ${tree.tree}` : base;
			}
			const name =
				stage.age >= FULL_GROWN_AGE ? `Splendid ${tree.tree.toLowerCase()}` : stage.crown === 'fruit' ? `${tree.tree} with ${tree.fruit}` : stage.crown === 'blossoms' ? `Blossoming ${tree.tree.toLowerCase()}` : tree.tree;
			return stage.age === 1 ? name : `${name}, ${stage.age} rings`;
		},
		/** A line about the stage, under its name. */
		about: (stage: TreeStage) => {
			if (stage.kind === 'seed') return ['Lying in the soil, waiting for the first notes.', 'Every hour of practice is a sip of water: the seed swells.', 'A first shoot is finding its way up.'][stage.step];
			if (stage.kind === 'seedling') return ['Two leaves, still very tender. Keep at it!', 'New leaves, and the roots take hold.', 'Standing up straight, like good posture when playing.'][stage.step];
			if (stage.kind === 'sapling') return ['The first real trunk.', 'The first branches reach out.', 'Almost a real tree, just a little more patience.'][stage.step];
			if (stage.age >= FULL_GROWN_AGE) return 'Complete. After the next ring it moves into your grove, and a new seed goes into the soil.';
			if (stage.crown === 'fruit') return 'Harvest time: the work bears fruit.';
			if (stage.crown === 'blossoms') return 'It’s blossoming! The first fruit is on its way.';
			return 'Every ring stands for 20 hours of practice.';
		},
		/** The complete trees so far. */
		grove: (count: number) => (count === 1 ? 'Your grove: 1 complete tree' : `Your grove: ${count} complete trees`),
		all: (duration: string) => `${duration} practised in all`,
		next: (duration: string, stage: string) => `${duration} to the next stage: ${stage}`,
		hint: 'After 10 hours the seed becomes a seedling, after 25 a small tree, after 45 an apple tree. It gains a ring every 20 hours, blossoms from 5 rings and bears fruit from 9. After 12 rings, at 285 hours, it is complete and moves into your grove; then the next fruit tree grows: cherry, pear, plum, quince, walnut.'
	},
	viewer: {
		back: 'My parts',
		counting: 'Counts as practice time',
		today: (duration: string) => `Today ${duration}`,
		idle: 'Still practising? Tap here and the pause counts too.',
		paused: 'Paused: tap the music to keep counting.',
		full: 'This opening has counted 3 hours. Open the part again to keep counting.',
		stopped: 'Practice time is off; nothing counts here any more.',
		notCounting: 'Practice time is off.',
		turnOn: 'Turn it on in your profile',
		elsewhere: 'Open in Drive (doesn’t count)',
		failed: 'The music couldn’t be loaded.',
		title: (part: string, piece: string) => `${part} · ${piece}`,
		view: 'View',
		views: { auto: 'Automatic', page: 'Whole page', width: 'Page width', spread: 'Two pages', half: 'Half pages' },
		autoAs: (mode: string) => `Automatic (${mode})`,
		zoom: 'Zoom',
		zoomIn: 'Zoom in',
		zoomOut: 'Zoom out',
		zoomReset: 'Back to 100 %',
		fullscreen: 'Full screen',
		exitFullscreen: 'Exit full screen',
		print: 'Print',
		printing: (page: number, pages: number) => `Preparing to print: page ${page} of ${pages} …`,
		printFailed: "Printing didn't work. Please try again.",
		showControls: 'Show toolbar',
		hideControls: 'Hide toolbar',
		barBottom: 'Toolbar to the bottom',
		barTop: 'Toolbar to the top',
		turnHint: 'Turn pages by tapping the left or right edge, with the arrow keys or a page-turn pedal.',
		tools: 'Tools',
		closeTools: 'Close tools',
		moveTools: 'Move the tools (arrow keys, Escape: automatic)',
		autoPlace: 'Place automatically',
		fold: 'Fold',
		toolsAt: (x: number, y: number) => `Tools at ${x} % from the left, ${y} % from the top`,
		toolsAuto: 'Tools placed automatically',
		popOut: 'Open in its own window, e.g. for a second screen',
		popOutBlocked: 'The window was blocked. Please allow pop-ups for this site.',
		windowTitle: (piece: string) => `Tools · ${piece}`,
		windowHint: 'Drag this window to a second screen if you like. Metronome, tuner and recording keep running here while the pages turn.'
	},
	recording: {
		title: 'Recording',
		play: 'Play here',
		open: 'Open recording',
		hint: 'The video loads from YouTube only when you play it.'
	},
	metronome: {
		title: 'Metronome',
		bpm: 'Beats per minute',
		slower: 'Slower',
		faster: 'Faster',
		tap: 'Tap',
		tapHint: 'Tap in tempo to take it over.',
		tempo: 'Tempo',
		meter: 'Time signature',
		noMeter: 'no bars',
		count: 'Beat',
		eighths: 'Eighths',
		dotted: 'Dotted quarters',
		start: 'Start',
		stop: 'Stop'
	},
	tuner: {
		title: 'Tuner',
		start: 'Turn on the microphone',
		stop: 'Stop',
		listening: 'Play a note …',
		noMic: 'No access to the microphone. Allow it in the browser’s settings.',
		insecure: 'Browsers give access to the microphone only over a secure connection (https).',
		tapToListen: 'Tap to listen',
		reference: 'Concert A',
		notes: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
		cents: (cents: number) => `${cents > 0 ? '+' : cents < 0 ? '−' : '±'}${Math.abs(cents)} cents`,
		inTune: 'In tune',
		low: 'flat',
		high: 'sharp',
		last: 'last heard',
		off: 'The microphone is off.'
	},
	drone: {
		title: 'Drone',
		note: 'Note',
		octave: 'Octave',
		fifth: 'with the fifth',
		volume: 'Volume',
		heard: 'Use the note heard',
		play: (note: string) => `Play ${note}`,
		stop: 'Drone off'
	},
	marks: {
		title: 'Notes',
		pen: 'Pen',
		graphite: 'Pencil',
		red: 'Red',
		blue: 'Blue',
		eraser: 'Eraser',
		undo: 'Undo',
		clear: 'Clear page',
		confirmClear: 'Delete all notes on this page?',
		done: 'Done',
		saving: 'Saving …',
		saved: 'Saved',
		queued: "Saved on this device; it's sent as soon as you're back online.",
		failed: (status: string) => (status ? `Not saved (error ${status}).` : 'Not saved. Please check the connection.'),
		private: 'Only you can see your notes.',
		symbolsTitle: 'Symbols',
		symbols: { downbow: 'Down-bow', upbow: 'Up-bow', breath: 'Breath mark', fermata: 'Fermata', pp: 'pianissimo', p: 'piano', mp: 'mezzo piano', mf: 'mezzo forte', f: 'forte', ff: 'fortissimo', cresc: 'crescendo', dim: 'decrescendo' },
		pageFull: 'This page is full. Erase something or use symbols, which take hardly any room.',
		nearlyFull: 'This page is nearly full. Symbols take hardly any room.',
		sharedNote: 'Offered to your section. Otherwise only you can see your notes.',
		profileTitle: 'Notes in your parts',
		count: (parts: number) => (parts === 1 ? 'In one part.' : `In ${parts} parts.`),
		deleteAll: 'Delete all notes',
		confirmDeleteAll: 'Delete all your notes in every part? This can’t be undone.'
	},
	/** Notes offered to and from the others who play the same part. */
	share: {
		share: 'Share with section',
		unshare: 'Stop sharing',
		confirm: 'Offer your notes in this part, as they are now, to your section? Everyone who plays this part sees them and can take them over or decline.',
		confirmUnshare: 'Take the offer back? What others already took over stays with them.',
		nothing: 'There are no notes to share here yet.',
		failed: 'That didn’t work. Please try again.',
		someone: 'Someone in your section',
		offered: (name: string, count: number) => `${name} offers you ${count === 1 ? 'a note' : `${count} notes`} in this part.`,
		show: 'Show',
		hide: 'Hide',
		pick: 'Tap an offered note to take it over.',
		onPage: (count: number) => (count ? `On this page: ${count}.` : 'None on this page.'),
		take: 'Take over note',
		takeAll: 'Take all',
		decline: 'Decline',
		done: 'Done',
		skipped: (count: number) => (count === 1 ? 'One note didn’t fit on its page any more.' : `${count} notes didn’t fit on their pages any more.`)
	},
	data: 'Practice time',
	dataOn: 'Recording',
	dataDay: 'Day',
	dataMinutes: 'Minutes',
	dataMarks: 'Notes in the parts',
	dataFile: 'File',
	dataPage: 'Page',
	dataStrokes: 'Strokes'
};
