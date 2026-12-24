/** Many members change orchestra at once (#618), /admin/orchesterwechsel. */
export const orchestraSwitch = {
	title: 'Change of orchestra',
	lead: 'Move many members to another orchestra at once, or set them to inactive, say at the start of the school year. Nobody gets a message.',
	/** The link on /admin. */
	link: 'Change orchestra for many',
	from: 'Now in',
	to: 'From now on',
	inactive: 'inactive',
	who: 'Who moves?',
	all: 'Select all',
	none: 'Clear selection',
	preview: 'Preview',
	previewTitle: 'Is this right?',
	previewLead: 'Nothing is saved yet. Afterwards you can undo the change with one tap for 30 days.',
	becomes: (before: string, after: string) => `${before} → ${after}`,
	becomesInactive: (orchestras: string) => `${orchestras}, becomes inactive: keeps access, no longer counted`,
	role: (roles: string) => `Stays ${roles}. Change it under “Members & rights” if needed.`,
	save: (n: number) => (n === 1 ? 'Move 1 member' : `Move ${n} members`),
	back: 'Back to the selection',
	last: (n: number, from: string, to: string, day: string) => `Last change: ${n === 1 ? '1 member' : `${n} members`} from ${from} to ${to}, on ${day}.`,
	undo: 'Undo',
	undone: (left: number) => (left === 0 ? 'The change is undone.' : `The change is undone. ${left === 1 ? '1 member was' : `${left} members were`} edited since and ${left === 1 ? 'stays' : 'stay'} as is.`),
	noUndo: 'There is no change left to undo.',
	choose: 'Choose where they move.',
	nobody: 'Choose who moves.',
	changed: 'The member list has changed in the meantime. Reload the page and look at the preview again.',
	empty: 'No member has an orchestra entered.'
};
