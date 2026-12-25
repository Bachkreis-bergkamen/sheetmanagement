import type { Texts } from '../types.ts';

/** Practice recordings from the section (#666), in the practice viewer. */
export const takes: Texts['takes'] = {
	/** The button in the toolbar and the panel's name. */
	title: 'Section recordings',
	empty: 'Nobody has recorded anything yet. Play a difficult passage, and the others with your part can practise along.',
	none: 'There is no recording for this part yet.',
	you: 'By you',
	record: 'Record a passage',
	recordHint: 'Three minutes at most. You listen to it first and then decide whether to share it.',
	recording: 'Recording',
	stop: 'Done',
	listen: 'Your recording',
	label: 'Which passage?',
	placeholder: 'e.g. bars 40 to 56, slowly',
	whoHears: 'Everyone who plays this part can hear it, and the librarians. Your name is shown with it.',
	share: 'Share',
	sharing: 'Sharing …',
	shared: 'Shared. Thanks for playing!',
	discard: 'Discard',
	remove: 'Delete',
	removeTake: (label: string) => `Delete the recording: ${label}`,
	confirmRemove: (label: string) => `Delete the recording “${label}”? This can’t be undone.`,
	unplayable: 'This device can’t play the recording. A newer browser or system can.',
	problems: {
		insecure: 'This browser can’t record here.',
		noMic: 'No microphone: allow the app to use it in the browser’s settings.',
		failed: 'That didn’t work. Please try again.',
		label: 'Please say which passage it is.',
		sound: 'The recording couldn’t be read. Please record it again.',
		tooLong: 'The recording is too large. Please record a shorter passage.',
		perPart: (max: number) => `You already have ${max} recordings of this part. Delete an old one first.`,
		perMember: (max: number) => `You already have ${max} recordings. Delete a few old ones first.`,
		rate: 'That was a lot at once. Please try again in an hour.',
		full: 'The orchestra’s storage is full. Please tell the admins.',
		notYours: 'This isn’t your recording.'
	},
	/** In "Download my data" and the preview before a member is deleted. */
	data: 'Section recordings',
	dataLabel: 'Passage',
	dataFile: 'Part (file)',
	dataSeconds: 'Seconds',
	dataAt: 'Recorded'
};
