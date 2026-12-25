import type { outsideCopy as de } from '../de/outsideCopy.ts';

/** The encrypted copy outside Google and Cloudflare (#639), on the status page and in its notice. */
export const outsideCopy: typeof de = {
	title: 'Copy outside Google and Cloudflare',
	off: 'Switched off. Setting it up: wiki, for admins, second backup.',
	offPill: 'Off',
	missing: (names: string) => `Only partly set up, so it’s off. Missing: ${names}.`,
	badKey: 'COPY_PUBLIC_KEY isn’t a key. `node scripts/outside-copy.mjs keys` makes one.',
	badUrl: 'COPY_URL has to start with https:// and include the bucket.',
	noDatabase: 'Without a database there is nothing to copy.',
	hint: 'Wiki, for admins, second backup.',
	goesOn: (copied: number, left: number) => `Copied ${copied} ${copied === 1 ? 'file' : 'files'}, ${left} to go; it continues by itself.`,
	done: (files: number) => `Done: the data and ${files} ${files === 1 ? 'file' : 'files'} are in the copy.`,
	upToDate: (files: number) => `Up to date, with ${files} ${files === 1 ? 'file' : 'files'}. The next round begins 30 days after the last.`,
	last: (when: string, files: number) => `Last copy: ${when}, with ${files} ${files === 1 ? 'file' : 'files'}`,
	never: 'No finished copy yet',
	underWay: 'A round is under way',
	overdueTitle: 'Second backup overdue',
	overdue: (days: number) => `The last copy outside is more than ${days} days old.`,
	overdueFirst: (days: number) => `The first copy outside hasn’t finished in ${days} days.`
};
