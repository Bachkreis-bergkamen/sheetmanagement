import type { Texts } from '../types.ts';

export const error: Texts['error'] = {
	title: 'Something went wrong',
	notFound: "This page doesn't exist.",
	noAccess: 'This page is for the organisers only',
	noAccessLead: 'Do you need it for your work in the orchestra? Then ask one of the organisers for the right to open it. You can carry on from here:',
	refused: "You can't go on here just now",
	forbidden: "This isn't available in the parents' area.",
	notFoundLead: 'Maybe the link is old or a piece was renamed. You can carry on from here:',
	unavailableTitle: "Can't be reached just now",
	unavailable: "Google isn't answering just now. Try again in a moment.",
	retry: 'Try again'
};
