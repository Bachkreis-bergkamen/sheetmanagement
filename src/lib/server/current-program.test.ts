import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./env.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./env.ts')>()),
	appEnv: () => ({ DEMO: 'true' }),
	isDemo: () => true,
	runInBackground: (promise: Promise<unknown>) => void promise.catch(() => {})
}));

const { demoClient, resetDemo } = await import('./demo/backend.ts');
const { listChildren } = await import('./google/drive.ts');
const { getLibrary, programOf } = await import('./library.ts');
const { getArchiveIndex } = await import('./archive-index.ts');
const { programFolderIds } = await import('./services.ts');
const { currentProgramInStep, currentProgramStatus, syncCurrentProgram } = await import('./current-program.ts');

beforeEach(async () => {
	resetDemo();
	await getArchiveIndex({ force: true });
});

/** The pieces a programme folder links to, by their archive folder ids. */
async function linked(folderUrl: string): Promise<string[]> {
	const id = folderUrl.split('/').pop()!;
	return (await listChildren(demoClient(), [id])).flatMap((entry) => (entry.shortcutDetails ? [entry.shortcutDetails.targetId] : [])).sort();
}

describe('syncCurrentProgram', () => {
	// Saving a programme two orchestras play syncs both folders in one call; the free plan
	// allows 50 Google requests per call, and the second orchestra's folder used to stop half-way.
	it('fills two orchestras’ folders in one call, within the free plan’s requests', async () => {
		const library = await getLibrary();
		const concert = library.concerts.find((c) => c.orchestras.length > 1 && !c.event?.past && c.program.length);
		expect(concert).toBeDefined();
		// Drive requests only: the page data loaded above refreshes the sheet in the background.
		const client = demoClient() as unknown as { fetchImpl: typeof fetch };
		const fetchImpl = client.fetchImpl;
		let driveRequests = 0;
		client.fetchImpl = (input, init) => {
			if (String(input).includes('/drive/v3/')) driveRequests++;
			return fetchImpl(input, init);
		};
		const results = [];
		for (const orchestra of concert!.orchestras) results.push(await syncCurrentProgram(concert!, library, orchestra));
		client.fetchImpl = fetchImpl;
		// Reading the programme folders (and making one), then one request per shortcut; nothing
		// that grows with the archive: crawling it again after each orchestra used up the rest.
		const changes = results.reduce((sum, result) => sum + result.added.length + result.removed.length + result.stuck.length, 0);
		expect(driveRequests).toBeLessThanOrEqual(changes + results.length * (programFolderIds().length + 3));

		for (const result of results) {
			const wanted = programOf(concert!, result.orchestra).flatMap((item) => (item.pieceId && library.piecesById.get(item.pieceId)?.detail ? [item.pieceId] : []));
			expect(await linked(result.folderUrl)).toEqual([...new Set(wanted)].sort());
		}

		// The cached archive knows the new links without crawling Drive again.
		const index = (await getArchiveIndex()).value;
		for (const result of results) {
			const program = result.folderName.replace(/^Programm /, '');
			const inIndex = index.pieces.filter((piece) => piece.programs?.includes(program)).map((piece) => piece.folderId).sort();
			expect(inIndex).toEqual(await linked(result.folderUrl));
		}
	});

	// Someone opening the folder in Drive sees what is played, not the whole symphony (#361).
	it('links only the movements a programme plays, and the whole piece again when it plays all', async () => {
		const library = await getLibrary();
		const concert = library.concerts.find((c) => c.orchestras.length && !c.event?.past);
		const orchestra = concert!.orchestras[0];
		const playing = (movements?: number[]) => ({ ...concert!, program: [{ title: 'Dvořák 9', pieceId: 'demo-dvorak', orchestra, ...(movements ? { movements } : {}) }] });

		const some = await syncCurrentProgram(playing([1, 4]), library, orchestra);
		expect(await linked(some.folderUrl)).toEqual(['demo-dvorak-satz-1', 'demo-dvorak-satz-4']);
		expect(some.added).toEqual(['Dvořák Op. 95 - Sinfonie Nr. 9 Aus der neuen Welt - 1. Satz', 'Dvořák Op. 95 - Sinfonie Nr. 9 Aus der neuen Welt - 4. Satz']);
		// The archive keeps it one piece, in the programme with those two folders: in step, nothing to do.
		const after = await getLibrary();
		const program = some.folderName.replace(/^Programm /, '');
		expect(after.piecesById.get('demo-dvorak')?.detail?.programLinks?.[program]).toEqual(['demo-dvorak-satz-1', 'demo-dvorak-satz-4']);
		expect(after.pieces.filter((piece) => piece.id.startsWith('demo-dvorak-satz'))).toEqual([]);
		expect(currentProgramInStep(currentProgramStatus(playing([1, 4]), after, orchestra))).toBe(true);
		expect(currentProgramInStep(currentProgramStatus(playing(), after, orchestra))).toBe(false);

		const whole = await syncCurrentProgram(playing(), after, orchestra);
		expect(await linked(whole.folderUrl)).toEqual(['demo-dvorak']);
		expect(currentProgramInStep(currentProgramStatus(playing(), await getLibrary(), orchestra))).toBe(true);
	});
});
