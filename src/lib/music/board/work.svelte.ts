import { invalidateAll } from '$app/navigation';
import * as t from '#lib/i18n/texts.ts';
import type { Board, BoardFile } from '../part-board.ts';
import { cutPages, openPdf } from './pdf-pages.ts';
import type { Cut } from './split-plan.ts';

const s = t.scanFix;

/** Originals that belong to another Google account and so couldn't go to the bin: whether one is still in the folder, and what to tell. */
export interface Leftover {
	kept: boolean;
	note: string;
}

/** What went wrong, as the server or Drive says it. */
const messageOf = async (response: Response) => ((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? t.pieceFolder.failed;

/**
 * What the Stimmen board does in Drive: one piece of work at a time, with a status while it
 * runs and what came of it. Every change goes through the piece's `hochladen` endpoint, which
 * answers with the board as Drive has it now.
 */
export class BoardWork {
	/** What is running, for the status line; empty: nothing. */
	busy = $state('');
	message = $state<{ ok: boolean; text: string } | null>(null);
	/** Work on several files that can end after the current one. */
	stoppable = $state(false);
	/** The pages found crooked or on their side, per file, once the whole piece was looked through. */
	crooked = $state<Record<string, number[]>>({});

	/**
	 * The board as the server read Drive right after a change. The page read again may come from
	 * a Worker instance whose cached archive is older for a while; until another piece is shown,
	 * the board trusts what came back from the change.
	 */
	#live = $state<{ pieceId: string; board: Board } | null>(null);
	#given: () => { pieceId: string; board: Board; maxBytes: number };

	constructor(given: () => { pieceId: string; board: Board; maxBytes: number }) {
		this.#given = given;
	}

	get board(): Board {
		const { pieceId, board } = this.#given();
		return this.#live?.pieceId === pieceId ? this.#live.board : board;
	}

	get #endpoint() {
		return `/stuecke/${encodeURIComponent(this.#given().pieceId)}/hochladen`;
	}

	async post<T>(body: Record<string, unknown>): Promise<T> {
		const { pieceId } = this.#given();
		const response = await fetch(this.#endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
		if (!response.ok) throw new Error(await messageOf(response));
		const answer = (await response.json()) as T & { board?: Board | null };
		if (answer.board) this.#live = { pieceId, board: answer.board };
		return answer;
	}

	/** One piece of work at a time: a status while it runs, the board read again after. */
	async run(label: string, work: () => Promise<string | void>) {
		this.busy = label;
		this.message = null;
		try {
			const done = await work();
			await invalidateAll();
			if (done) this.message = { ok: true, text: done };
		} catch (error) {
			console.error(error);
			this.fail(error);
			await invalidateAll();
		} finally {
			this.busy = '';
		}
	}

	fail(error: unknown) {
		this.message = { ok: false, text: (error as Error).message || t.pieceFolder.failed };
	}

	/**
	 * Uploads a PDF under a part's convention name; the browser sends it to Drive itself.
	 * `replace`: the files it may take the place of; another file already on the row is refused.
	 * `revise`: the file this is a new version of; it keeps its name. With `restore` its original comes back.
	 * Answers with the file it replaced, if any.
	 */
	async send(blob: Blob, part: string, fileName: string, replace: string[] = [], revise?: { id: string; restore?: boolean }): Promise<string | undefined> {
		if (!(blob.size > 0) || blob.size > this.#given().maxBytes) throw new Error(t.pieceFolder.tooLarge);
		// No part yet (a name the app couldn't read): the server names it from the file's own name.
		const { url, replacedId } = await this.post<{ url: string; replacedId?: string }>({ step: 'start', name: fileName, size: blob.size, part: part.trim() || undefined, replace, revise: revise?.id, restore: revise?.restore });
		const sent = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/pdf' }, body: blob });
		if (!sent.ok) {
			const answer = (await sent.json().catch(() => null)) as { error?: { message?: string; errors?: { reason?: string }[] } } | null;
			const quota = answer?.error?.errors?.some((e) => /quota/i.test(e.reason ?? '')) || /quota/i.test(answer?.error?.message ?? '');
			throw new Error(quota ? t.pieceFolder.noQuota : (answer?.error?.message ?? `Drive ${sent.status}`));
		}
		return replacedId;
	}

	/**
	 * Cuts a file into parts and uploads them. A part may take the place of the file itself and, with
	 * `replaces`, of another one. `bin`: the whole file goes to the bin once all parts are there;
	 * the answer says when it couldn't.
	 */
	async cut(file: { id: string; fileName: string }, cuts: (Cut & { replaces?: string })[], bin: boolean): Promise<Leftover> {
		const source = await openPdf(await this.read(file));
		const replaced: (string | undefined)[] = [];
		for (const { part, pages, replaces } of cuts) replaced.push(await this.send(await cutPages(source, pages), part, `${part}.pdf`, [file.id, ...(replaces ? [replaces] : [])]));
		return bin ? this.binOriginals([file.id], replaced) : { kept: false, note: '' };
	}

	/** Bins the originals of a split or merge, except one a result was uploaded into (same name: a new revision of it). */
	async binOriginals(ids: string[], replaced: (string | undefined)[]): Promise<Leftover> {
		const gone = ids.filter((id) => !replaced.includes(id));
		if (!gone.length) return { kept: false, note: '' };
		const { aside = [], kept = [] } = await this.post<{ aside?: string[]; kept?: string[] }>({ step: 'bin', fileIds: gone });
		return { kept: kept.length > 0, note: [...aside.map(t.pieceFolder.aside), ...kept.map(t.pieceFolder.kept)].join(' ') };
	}

	/** A file of the folder, to cut or join its pages. */
	async read(file: { id: string; fileName: string }): Promise<ArrayBuffer> {
		const response = await fetch(`/api/noten/${encodeURIComponent(file.id)}`);
		if (!response.ok) throw new Error(t.pieceFolder.board.cantRead(file.fileName));
		return response.arrayBuffer();
	}

	/** A scan as it was before it was straightened, as Drive has kept it. */
	async original(file: { id: string }): Promise<Blob> {
		const response = await fetch(`${this.#endpoint}?original=${encodeURIComponent(file.id)}`);
		if (!response.ok) throw new Error(await messageOf(response));
		return response.blob();
	}

	/** One file's new version, e.g. straightened. */
	revise(file: BoardFile, pdf: Blob) {
		return this.run(s.saving, async () => {
			await this.send(pdf, '', file.fileName, [], { id: file.id });
			delete this.crooked[file.id];
			await this.post({ step: 'done' });
			await this.#reread([file]);
			return s.saved(file.fileName);
		});
	}

	/**
	 * Gives several files a new version, one after the other so a phone's memory holds one at a
	 * time. One that fails stays as it is and is named at the end; the others go on.
	 */
	reviseAll<F extends { id: string; fileName: string }>(files: F[], restore: boolean, label: (file: number, files: number) => string, done: (files: number) => string, pdfOf: (file: F) => Promise<Blob>) {
		return this.run(label(1, files.length), async () => {
			const revised: F[] = [];
			const failed: string[] = [];
			this.stoppable = true;
			try {
				for (const [i, file] of files.entries()) {
					if (!this.stoppable) break;
					this.busy = label(i + 1, files.length);
					try {
						await this.send(await pdfOf(file), '', file.fileName, [], { id: file.id, restore });
						revised.push(file);
						delete this.crooked[file.id];
					} catch (error) {
						console.error(error);
						failed.push(`${file.fileName} (${(error as Error).message})`);
					}
				}
			} finally {
				this.stoppable = false;
			}
			await this.post({ step: 'done' });
			await this.#reread(revised);
			if (failed.length) throw new Error(`${revised.length ? `${done(revised.length)} ` : ''}${s.notChanged(failed.join(', '))}`);
			return done(revised.length);
		});
	}

	/** The browser keeps a part for ten minutes; whoever opens it now should see the new one. */
	#reread(files: { id: string }[]) {
		return Promise.all(files.map((file) => fetch(`/api/noten/${encodeURIComponent(file.id)}`, { cache: 'reload' }).catch(() => null)));
	}
}
