import { fail, isHttpError, redirect } from '@sveltejs/kit';
import { config } from '#lib/config/index.ts';
import { formatInstrument, playableInstruments } from '#lib/music/my-parts.ts';
import { formText } from '#lib/server/feedback.ts';
import { addPlaceholder, createPieceFolder, FolderError } from '#lib/server/piece-folder.ts';
import * as t from '#lib/i18n/texts.ts';

/** The piece's folder in Drive, then the page to upload into it. */
export async function createFolder(locals: App.Locals, id: string, request: Request) {
	const name = formText(await request.formData(), 'name', 150);
	const folder = await inDrive(() => createPieceFolder(locals, id, name), 'Creating a piece folder');
	if (typeof folder !== 'string') return fail(folder.status, { folderError: folder.message, folderName: name });
	redirect(303, `/stuecke/${encodeURIComponent(folder)}/noten?ordner`);
}

/** A "… - FEHLT" placeholder, so the gap shows everywhere. */
export async function addMissingPart(locals: App.Locals, id: string, request: Request) {
	const data = await request.formData();
	const instrument = formText(data, 'instrument');
	if (!playableInstruments(config).includes(instrument)) return fail(400, { placeholderError: t.reports.unknownPart });
	const number = Number(formText(data, 'number'));
	const part = formatInstrument({ instrument, numbers: number >= 1 && number <= 8 ? [number] : [] });
	const name = await inDrive(() => addPlaceholder(locals, id, part), 'Creating a placeholder');
	if (typeof name !== 'string') return fail(name.status, { placeholderError: name.message });
	return { placeholderCreated: name };
}

/** A Drive change for the folder tools; what went wrong as a status and message for the form. */
async function inDrive(work: () => Promise<string>, what: string): Promise<string | { status: number; message: string }> {
	try {
		return await work();
	} catch (cause) {
		if (cause instanceof FolderError) return { status: cause.status, message: cause.message };
		if (isHttpError(cause)) throw cause;
		console.error(`${what} in Drive failed:`, cause);
		return { status: 503, message: t.pieceFolder.failed };
	}
}
