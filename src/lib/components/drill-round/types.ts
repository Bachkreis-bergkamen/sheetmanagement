/** What a round says to an answer. `gentle`: a new note tried and not reached yet, which isn't wrong. */
export interface Shown {
	correct: boolean;
	text: string;
	tip?: string;
	gentle?: boolean;
}
