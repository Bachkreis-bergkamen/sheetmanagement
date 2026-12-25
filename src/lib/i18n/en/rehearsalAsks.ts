/** "Please rehearse" (#615): asked on "My parts", counted on the rehearsal plan. */
export const rehearsalAsks = {
	ask: 'Please rehearse',
	/** On a phone, beside the part. */
	short: 'Rehearse',
	/** The button once asked, with the passage if there is one. */
	asked: (passage: string) => (passage ? `Asked to rehearse: ${passage}` : 'Asked to rehearse'),
	title: (piece: string) => `Please rehearse: ${piece}`,
	lead: 'Whoever plans the rehearsals only sees how many asked, never your name. If at least three from your section ask, the instrument and the passages are shown too.',
	passage: 'Which passage?',
	optional: 'optional',
	passageHint: 'from bar 40',
	send: 'Ask',
	change: 'Change',
	takeBack: 'Take back',
	close: 'Close',
	gone: 'No more rehearsals are planned for this piece.',
	failed: 'Your request couldn’t be saved. Please try again.',
	/** On the rehearsal plan. */
	total: (n: number) => (n === 1 ? '1 request' : `${n} requests`),
	section: (instrument: string, n: number, passages: string[]) => `${instrument} (${n})${passages.length ? `: ${passages.join(' · ')}` : ''}`,
	explain: 'Requests come from “My parts”, without names. Instrument and passages are shown when at least three from a section ask for the piece. They go away after the rehearsal.',
	/** In "Download my data" and the preview before a member is deleted. */
	data: 'Rehearsal requests',
	dataConcert: 'Concert',
	dataPiece: 'Piece',
	dataPassage: 'Passage',
	dataAt: 'Asked on'
};
