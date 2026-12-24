import type { Texts } from '../types.ts';

/** The mail that brings a message from the orchestra's website, and what can go wrong with it. */
export const websiteMessage: Texts['websiteMessage'] = {
	subject: (subject: string) => `[Website] ${subject}`,
	body: (name: string, email: string, text: string) =>
		`${name} <${email}> wrote through the form on the website. “Reply” goes straight to this address; it hasn’t been verified.\n\n${text}`,
	lost: (topic) => (topic === 'mitgliedschaft' ? 'A membership application from the website couldn’t be sent' : 'A message from the website couldn’t be sent'),
	problems: {
		name: 'Please enter your name.',
		email: 'Please enter a valid email address.',
		message: 'Please write a message of at most 5000 characters.',
		file: 'This file isn’t accepted.',
		rate: 'Too many messages in a short time. Please try again later.',
		unavailable: 'The message couldn’t be sent right now.'
	}
};
