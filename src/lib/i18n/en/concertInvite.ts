import type { Texts } from '../types.ts';

export const concertInvite: Texts['concertInvite'] = {
	/** The button on the concert's page, and the window it opens. */
	title: 'Invite friends and family',
	lead: 'A picture and a text to pass on, for example by WhatsApp or in your status.',
	picture: (concert) => `Invitation: ${concert}`,
	format: 'Format',
	formats: { post: 'Message', story: 'Status' },
	colour: 'Colour',
	colours: { colour: 'Coloured', black: 'Black' },
	text: 'Your text with it',
	textHint: 'Change it as you like.',
	share: 'Share',
	save: 'Save the picture',
	copy: 'Copy the text',
	close: 'Close',
	failed: 'The picture couldn’t be drawn on this device. You can still send the text.',
	greeting: 'Will you come to our concert?',
	weplay: 'We’re playing:',
	musicBy: (names, more) => `Music by ${names.join(', ')}${more ? ' and others' : ''}`
};
