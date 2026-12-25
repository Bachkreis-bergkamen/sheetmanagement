/** The list of contents of the copy outside (#639), written last in each round and read first when restoring. No imports from the app. */

export const CONTENTS = 'inhalt.box';

export interface CopiedFile {
	/** Where it goes when restored: "Noten/<Stück>/<Datei>" or "Fotos/<Schlüssel in R2>". */
	path: string;
	/** Its boxes are "<name>.0", "<name>.1" … */
	name: string;
	pieces: number;
	bytes: number;
}

export interface Contents {
	version: 1;
	/** ISO time the round ended. */
	at: string;
	/** The box with everything people maintain, like "Alles herunterladen". */
	data: string;
	files: CopiedFile[];
}
