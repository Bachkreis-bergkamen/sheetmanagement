import type { Texts } from '../types.ts';

/** A member's own look back at the year (#592). */
export const myYear: Texts['myYear'] = {
	lead: 'What it all added up to. Only you can see this page.',
	signInNeeded: 'You can see your year once you are signed in as a member.',
	years: 'Year',
	empty: 'Nothing here yet. Your year starts with the first rehearsal or concert you come to.',
	concerts: (n: number) => (n === 1 ? 'concert' : 'concerts'),
	rehearsals: (n: number) => (n === 1 ? 'rehearsal' : 'rehearsals'),
	pieces: (n: number) => (n === 1 ? 'piece' : 'different pieces'),
	practised: 'practised',
	practice: (days: number, month: string) => `Practised on ${days === 1 ? 'one day' : `${days} days`}, most of it in ${month}.`,
	composer: (name: string, pieces: number) => `You played ${name} the most: ${pieces} pieces.`,
	debutsTitle: 'On the programme for the first time',
	debutsLead: 'The orchestra had never played this before.',
	monthsTitle: 'Month by month',
	month: (month: string, concerts: number, rehearsals: number) =>
		`${month}: ${[concerts ? `${concerts} ${concerts === 1 ? 'concert' : 'concerts'}` : '', rehearsals ? `${rehearsals} ${rehearsals === 1 ? 'rehearsal' : 'rehearsals'}` : ''].filter(Boolean).join(', ') || 'nothing'}`,
	concertsTitle: 'Your concerts',
	howCounted: 'This goes by the attendance list. Where none was taken, your yes counts.',
	shareTitle: (year: number) => `My year ${year}`,
	share: (orchestra: string, year: number, parts: string[]) => `My year ${year} (${orchestra}): ${parts.join(', ')}.`,
	title: (year: number) => `Your year ${year}`,
	cardHint: 'Concerts, rehearsals and pieces at a glance',
	profileTitle: 'Your year',
	profileLead: 'Your concerts, rehearsals and pieces, year by year. Only you can see this.',
	open: 'Look back'
};
