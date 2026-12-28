import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from './db/memory.ts';
import { GoogleApiError } from './google/client.ts';
import { getLibrary } from './library.ts';
import type { LibraryPiece } from './library.ts';

/** A confirmed upload on its way into the piece's folder in Drive (addPartFile). */

const drive = { startUpload: vi.fn(), sendUpload: vi.fn(), trashFile: vi.fn(), listChildren: vi.fn(), moveFile: vi.fn(), createFolder: vi.fn(), liveFile: vi.fn() };
const [service, owner] = [{ as: 'service' }, { as: 'owner' }];
const patched = vi.fn();
let store = memoryStore();
vi.mock('./db/index.ts', () => ({ getStore: () => store }));
vi.mock('./services.ts', () => ({ driveWriteEnabled: () => true, getGoogle: () => ({ client: service }), requireSetting: () => 'archive' }));
vi.mock('./drive-account.ts', () => ({ canConnectDrive: () => true, driveAccount: async () => null, driveAccountClient: async () => owner }));
vi.mock('./archive-index.ts', () => ({ getArchiveIndex: async () => ({ value: { pieces: [{ folderId: 'f', name: 'Egmont', files: [] }] } }), putInArchiveIndex: async (piece: unknown) => patched(piece) }));
vi.mock('./library.ts', () => ({ getLibrary: vi.fn() }));
vi.mock('./repertoire.ts', () => ({ getMusicConfig: vi.fn() }));
vi.mock('./auth/index.ts', () => ({ requireRight: vi.fn() }));
vi.mock('./sheet-writes.ts', () => ({ SheetLayoutError: class extends Error {} }));
vi.mock('./google/drive.ts', async (original) => ({ ...(await original<object>()), ...Object.fromEntries(Object.entries(drive).map(([name, call]) => [name, (...args: unknown[]) => call(...args)])) }));

const { addPartFile, binFiles, takesParts } = await import('./piece-folder.ts');

const PDF = 'application/pdf';
const DOC = 'application/vnd.google-apps.document';
const file = (fileName: string, status = 'ok', section = '') => ({ id: fileName, fileName, label: '', status, section, mimeType: status === 'missing' ? DOC : PDF });
const pieceWith = (...parts: ReturnType<typeof file>[]) => ({ id: 'f', title: 'Egmont', detail: { id: 'f', title: 'Egmont', folderName: 'Egmont', parts } }) as unknown as LibraryPiece;
const content = new Blob(['%PDF-'], { type: PDF });

beforeEach(() => {
	for (const call of [...Object.values(drive), patched]) call.mockReset();
	store = memoryStore();
	drive.startUpload.mockResolvedValue('https://upload/1');
	drive.listChildren.mockResolvedValue([]);
});

describe('putting an uploaded part into the archive', () => {
	it('names it by the convention, as the archive’s owner, and bins the placeholder', async () => {
		drive.listChildren.mockResolvedValue([
			{ id: 'neu', name: 'Egmont - Horn II.pdf', mimeType: PDF },
			{ id: 'fehlt', name: 'Egmont - Horn II - FEHLT', mimeType: DOC }
		]);
		expect(await addPartFile(pieceWith(file('Egmont - Viola.pdf'), file('Egmont - Horn II - FEHLT', 'missing')), 'Horn II', content, 'http://app')).toBe('Egmont - Horn II.pdf');
		expect(drive.startUpload).toHaveBeenCalledWith(owner, expect.objectContaining({ name: 'Egmont - Horn II.pdf', folderId: 'f', replaceId: undefined }), 'http://app');
		expect(drive.sendUpload).toHaveBeenCalledWith(owner, 'https://upload/1', content);
		expect(drive.trashFile).toHaveBeenCalledWith(owner, 'fehlt');
		expect(patched).toHaveBeenCalledWith(expect.objectContaining({ files: [expect.objectContaining({ id: 'neu' })] }));
	});

	it('fills an empty file of the same part, but leaves one that holds more', async () => {
		await addPartFile(pieceWith(file('Egmont - Horn II - LEER.pdf', 'empty')), 'Horn II', content, '');
		expect(drive.startUpload).toHaveBeenLastCalledWith(service, expect.objectContaining({ name: 'Egmont - Horn II.pdf', replaceId: 'Egmont - Horn II - LEER.pdf' }), '');
		await addPartFile(pieceWith(file('Egmont - Horn I & II - UNVOLLSTÄNDIG.pdf', 'incomplete')), 'Horn II', content, '');
		expect(drive.startUpload).toHaveBeenLastCalledWith(owner, expect.objectContaining({ replaceId: undefined }), '');
	});

	it('never writes over a part that is there', async () => {
		await expect(addPartFile(pieceWith(file('Egmont - Horn II.pdf')), 'Horn II', content, '')).rejects.toMatchObject({ status: 409 });
		expect(drive.startUpload).not.toHaveBeenCalled();
	});

	it('leaves a piece kept as a folder per movement alone: its movements would no longer show', async () => {
		const symphony = pieceWith(file('Egmont - 1. Satz - Viola.pdf', 'ok', '1. Satz'));
		expect(takesParts(symphony)).toBe(false);
		await expect(addPartFile(symphony, 'Horn II', content, '')).rejects.toMatchObject({ status: 409 });
	});

	it('counts as done once Drive has it, even if the folder can’t be read again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		drive.listChildren.mockRejectedValue(new Error('slow'));
		expect(await addPartFile(pieceWith(file('Egmont - Viola.pdf')), 'Horn II', content, '')).toBe('Egmont - Horn II.pdf');
	});
});

describe('taking the originals of a split away', () => {
	const pile = 'Egmont - Percussion.pdf';
	const no = () => Promise.reject(new GoogleApiError(403, 'insufficientFilePermissions', ''));
	const bin = () => binFiles({} as App.Locals, 'f', [pile]);

	beforeEach(() => {
		vi.mocked(getLibrary).mockResolvedValue({ piecesById: new Map([['f', pieceWith(file(pile))]]) } as unknown as Awaited<ReturnType<typeof getLibrary>>);
		drive.createFolder.mockResolvedValue({ id: 'aside' });
		drive.liveFile.mockResolvedValue({ id: 'aside' });
	});

	it('bins them as their owner', async () => {
		expect(await bin()).toEqual({ aside: [], kept: [] });
		expect(drive.trashFile).toHaveBeenCalledExactlyOnceWith(owner, pile);
		expect(drive.moveFile).not.toHaveBeenCalled();
	});

	it('moves one of another account out of the folder, into one folder made once', async () => {
		drive.trashFile.mockImplementation(no);
		expect(await bin()).toEqual({ aside: [pile], kept: [] });
		await bin();
		expect(drive.trashFile.mock.calls.slice(0, 2)).toEqual([[owner, pile], [service, pile]]);
		expect(drive.moveFile).toHaveBeenLastCalledWith(owner, pile, 'f', 'aside');
		expect(drive.createFolder).toHaveBeenCalledExactlyOnceWith(owner, 'Aussortierte Noten', 'root');
	});

	it('says which one nobody may move, but not when Drive only has trouble', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		drive.trashFile.mockImplementation(no);
		drive.moveFile.mockImplementation(no);
		expect(await bin()).toEqual({ aside: [], kept: [pile] });
		drive.trashFile.mockRejectedValue(new GoogleApiError(500, 'backendError', ''));
		await expect(bin()).rejects.toThrow('backendError');
	});
});
