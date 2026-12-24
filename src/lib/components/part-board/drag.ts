/** What is dragged across the Stimmen board: a file already in the folder, or a new one not uploaded yet. */
const FILE = 'application/x-board-file';
const STAGED = 'text/x-staged';

export interface DraggedFile {
	fileId: string;
	/** The row it is dragged from; none for a file no row takes. */
	from?: string;
}

export function dragFile(event: DragEvent, file: DraggedFile) {
	event.dataTransfer?.setData(FILE, JSON.stringify(file));
	if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

export const dragStaged = (event: DragEvent, index: number) => event.dataTransfer?.setData(STAGED, String(index));

/** What was dropped: a file of the folder, the index of a new one, or files from the computer. */
export function dropped(event: DragEvent): { file?: DraggedFile; staged?: number; files: File[] } {
	const file = event.dataTransfer?.getData(FILE);
	const staged = event.dataTransfer?.getData(STAGED);
	return { ...(file ? { file: JSON.parse(file) as DraggedFile } : {}), ...(staged ? { staged: Number(staged) } : {}), files: [...(event.dataTransfer?.files ?? [])] };
}
