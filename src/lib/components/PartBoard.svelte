<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { readInstrumentation, writeInstrumentation } from '#lib/music/instrumentation.ts';
	import { evenPages, parsePages, rangesText } from '#lib/music/page-ranges.ts';
	import type { Board, BoardFile, BoardSlot } from '#lib/music/part-board.ts';
	import type { PagePlan } from '#lib/music/scan-fix.ts';
	import Icon from './Icon.svelte';

	/**
	 * The Stimmen board for librarians: the Besetzung row by row with the PDFs that fill it.
	 * A file is on a row by its name only, so everything here ends in Drive: dropping a PDF on a
	 * row uploads it under that part's name (replacing the one there as a new revision), moving
	 * a file renames it (swapping names with the one on the row, or binning that one), and
	 * splitting or merging cuts and joins the pages in the browser, then uploads the result.
	 */
	let {
		pieceId,
		board,
		canEditBesetzung,
		maxBytes
	}: {
		pieceId: string;
		board: Board;
		canEditBesetzung: boolean;
		maxBytes: number;
	} = $props();

	const b = t.pieceFolder.board;
	const s = t.scanFix;
	const endpoint = $derived(`/stuecke/${encodeURIComponent(pieceId)}/hochladen`);
	/** The drag of a file already in the folder, as opposed to files from the computer. */
	const DRAG = 'application/x-board-file';

	let busy = $state('');
	let message = $state<{ ok: boolean; text: string } | null>(null);
	let over = $state<string | null>(null);
	let conflict = $state<{ fileId: string; part: string; from?: string; taken: string } | null>(null);

	interface Staged {
		file: File;
		part: string;
	}
	let staged = $state<Staged[]>([]);
	let selected = $state<string[]>([]);
	/**
	 * The board as the server read Drive right after a change. The page read again may come from
	 * a Worker instance whose cached archive is older for a while; until another piece is shown,
	 * the board trusts what came back from the change.
	 */
	let live = $state<{ pieceId: string; board: Board } | null>(null);
	const shown = $derived(live?.pieceId === pieceId ? live.board : board);

	const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
	const slotTexts = $derived(shown.slots.map((slot) => slot.text));
	/** The rows each file is on, to know where a moved or merged file came from. */
	const rowsOf = $derived.by(() => {
		const rows = new Map<string, string[]>();
		for (const slot of shown.slots) for (const file of slot.files) rows.set(file.id, [...(rows.get(file.id) ?? []), slot.text]);
		return rows;
	});
	const allFiles = $derived.by(() => {
		const files = new Map<string, BoardFile>();
		for (const slot of shown.slots) for (const file of slot.files) files.set(file.id, file);
		for (const file of shown.loose) files.set(file.id, file);
		return files;
	});
	/** "Flöte 1" and "Flöte 2" → "Flöte 1 & 2": what a file for several rows is called. */
	const combined = (parts: string[]) => writeInstrumentation(readInstrumentation(parts.join('; '), config));
	const partOf = (fileId: string) => {
		const rows = rowsOf.get(fileId) ?? [];
		if (rows.length) return rows.includes('Partitur') ? 'Partitur' : combined(rows);
		return shown.loose.find((file) => file.id === fileId)?.voices ?? '';
	};

	async function post<T>(body: Record<string, unknown>): Promise<T> {
		const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
		if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? t.pieceFolder.failed);
		const answer = (await response.json()) as T & { board?: Board | null };
		if (answer.board) live = { pieceId, board: answer.board };
		return answer;
	}

	/** One piece of work at a time: a status while it runs, the board read again after. */
	async function run(label: string, work: () => Promise<string | void>) {
		busy = label;
		message = null;
		try {
			const done = await work();
			await invalidateAll();
			if (done) message = { ok: true, text: done };
		} catch (error) {
			console.error(error);
			message = { ok: false, text: (error as Error).message || t.pieceFolder.failed };
			await invalidateAll();
		} finally {
			busy = '';
		}
	}

	/**
	 * Uploads a PDF under a part's convention name; the browser sends it to Drive itself.
	 * `replace`: the files it may take the place of; another file already on the row is refused.
	 * `revise`: the file this is a new version of; it keeps its name. With `restore` its original comes back.
	 */
	async function send(blob: Blob, part: string, fileName: string, replace: string[] = [], revise?: { id: string; restore?: boolean }): Promise<string | undefined> {
		if (!(blob.size > 0) || blob.size > maxBytes) throw new Error(t.pieceFolder.tooLarge);
		// No part yet (a name the app couldn't read): the server names it from the file's own name.
		const { url, replacedId } = await post<{ url: string; replacedId?: string }>({ step: 'start', name: fileName, size: blob.size, part: part.trim() || undefined, replace, revise: revise?.id, restore: revise?.restore });
		const sent = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/pdf' }, body: blob });
		if (!sent.ok) {
			const answer = (await sent.json().catch(() => null)) as { error?: { message?: string; errors?: { reason?: string }[] } } | null;
			const quota = answer?.error?.errors?.some((e) => /quota/i.test(e.reason ?? '')) || /quota/i.test(answer?.error?.message ?? '');
			throw new Error(quota ? t.pieceFolder.noQuota : (answer?.error?.message ?? `Drive ${sent.status}`));
		}
		return replacedId;
	}

	/** Bins the originals of a split or merge, except one a result was uploaded into (same name: a new revision of it). */
	async function binOriginals(ids: string[], replaced: (string | undefined)[]) {
		const gone = ids.filter((id) => !replaced.includes(id));
		if (gone.length) await post({ step: 'bin', fileIds: gone });
	}

	/** PDFs from the computer onto the board: the parts the app reads from their names, to check before uploading. */
	async function stage(files: FileList | File[] | null | undefined, part?: string) {
		const all = [...(files ?? [])];
		const pdfs = all.filter(isPdf);
		message = all.length > pdfs.length ? { ok: false, text: t.pieceFolder.notPdf(all.filter((file) => !isPdf(file)).map((file) => file.name).join(', ')) } : null;
		if (!pdfs.length) return;
		if (part !== undefined) {
			staged = [...staged, ...pdfs.map((file) => ({ file, part }))];
			return;
		}
		try {
			const answer = await post<{ files: { part?: string }[] }>({ step: 'names', names: pdfs.map((file) => file.name) });
			staged = [...staged, ...pdfs.map((file, i) => ({ file, part: answer.files[i]?.part ?? '' }))];
		} catch (error) {
			message = { ok: false, text: (error as Error).message };
		}
	}

	function uploadStaged() {
		const files = staged;
		run(b.uploading, async () => {
			const failed: string[] = [];
			const left: typeof files = [];
			for (const [i, item] of files.entries()) {
				busy = t.pieceFolder.uploading(i + 1, files.length);
				try {
					await send(item.file, item.part, item.file.name);
				} catch (error) {
					console.error(error);
					failed.push(`${item.file.name} (${(error as Error).message})`);
					left.push(item);
				}
			}
			await post({ step: 'done' });
			staged = left;
			if (failed.length) throw new Error(t.pieceFolder.notUploaded(failed.join(', ')));
			return t.pieceFolder.uploaded(files.length);
		});
	}

	/**
	 * A single PDF dropped on a row goes up at once: the row says which part it is.
	 * `replace`: chosen with "Ersetzen", so the row's file may be replaced; a drop on a taken row is refused.
	 */
	function uploadTo(slot: BoardSlot, file: File, replace = false) {
		run(b.uploadingTo(slot.text), async () => {
			await send(file, slot.text, file.name, replace ? slot.files.map((own) => own.id) : []);
			await post({ step: 'done' });
			return b.uploadedTo(slot.text);
		});
	}

	function assign(fileId: string, part: string, from?: string, then?: 'swap' | 'replace') {
		if (from === part) return;
		run(b.moving, async () => {
			const answer = await post<{ name: string; taken?: string }>({ step: 'assign', fileId, part, from, then });
			if (answer.taken) {
				conflict = { fileId, part, from, taken: answer.taken };
				return;
			}
			conflict = null;
			return b.renamed(answer.name);
		});
	}

	function dragFile(event: DragEvent, fileId: string, from?: string) {
		event.dataTransfer?.setData(DRAG, JSON.stringify({ fileId, from }));
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	function dropOn(event: DragEvent, slot: BoardSlot) {
		event.preventDefault();
		over = null;
		const moved = event.dataTransfer?.getData(DRAG);
		if (moved) {
			const { fileId, from } = JSON.parse(moved) as { fileId: string; from?: string };
			assign(fileId, slot.text, from);
			return;
		}
		const staging = event.dataTransfer?.getData('text/x-staged');
		if (staging) {
			const item = staged[Number(staging)];
			if (item) item.part = slot.text;
			return;
		}
		const files = [...(event.dataTransfer?.files ?? [])].filter(isPdf);
		if (files.length === 1) uploadTo(slot, files[0]);
		else if (files.length) stage(files, slot.text);
	}

	function dropOnBoard(event: DragEvent) {
		event.preventDefault();
		over = null;
		if (event.dataTransfer?.files.length) stage(event.dataTransfer.files);
	}

	const allowDrop = (event: DragEvent, key: string) => {
		event.preventDefault();
		over = key;
	};

	function markMissing(slot: BoardSlot) {
		run(b.marking, async () => t.pieceFolder.placeholderCreated((await post<{ name: string }>({ step: 'placeholder', part: slot.text })).name));
	}

	function addToBesetzung(voices: string) {
		run(b.addingVoice, async () => {
			await post({ step: 'besetzung', voices });
			return b.voiceAdded(voices);
		});
	}

	/** The scan being straightened (#455). */
	let fixing = $state<BoardFile | null>(null);
	/** The whole piece being looked through, to straighten it in one go. */
	let fixingAll = $state(false);
	/** The pages found crooked or on their side, per file, once the whole piece was looked through. */
	let crooked = $state<Record<string, number[]>>({});
	/** Work on several files that can end after the current one. */
	let stoppable = $state(false);
	const scans = $derived([...allFiles.values()].filter((file) => file.status !== 'missing' && file.mimeType === 'application/pdf'));
	const straightened = $derived(scans.filter((file) => file.straightened));

	/** The browser keeps a part for ten minutes; whoever opens it now should see the new one. */
	const reread = (files: { id: string }[]) => Promise.all(files.map((file) => fetch(`/api/noten/${encodeURIComponent(file.id)}`, { cache: 'reload' }).catch(() => null)));

	function saveStraight(file: BoardFile, pdf: Blob) {
		fixing = null;
		run(s.saving, async () => {
			await send(pdf, '', file.fileName, [], { id: file.id });
			delete crooked[file.id];
			await post({ step: 'done' });
			await reread([file]);
			return s.saved(file.fileName);
		});
	}

	/**
	 * Gives several files a new version, one after the other so a phone's memory holds one at a
	 * time. One that fails stays as it is and is named at the end; the others go on.
	 */
	function reviseAll<F extends { id: string; fileName: string }>(files: F[], restore: boolean, label: (file: number, files: number) => string, done: (files: number) => string, pdfOf: (file: F) => Promise<Blob>) {
		run(label(1, files.length), async () => {
			const revised: F[] = [];
			const failed: string[] = [];
			stoppable = true;
			try {
				for (const [i, file] of files.entries()) {
					if (!stoppable) break;
					busy = label(i + 1, files.length);
					try {
						await send(await pdfOf(file), '', file.fileName, [], { id: file.id, restore });
						revised.push(file);
						delete crooked[file.id];
					} catch (error) {
						console.error(error);
						failed.push(`${file.fileName} (${(error as Error).message})`);
					}
				}
			} finally {
				stoppable = false;
			}
			await post({ step: 'done' });
			await reread(revised);
			if (failed.length) throw new Error(`${revised.length ? `${done(revised.length)} ` : ''}${s.notChanged(failed.join(', '))}`);
			return done(revised.length);
		});
	}

	function saveAllStraight(files: { id: string; fileName: string; plans: PagePlan[] }[]) {
		fixingAll = false;
		reviseAll(files, false, s.savingFile, s.savedAll, async ({ id, plans }) => (await import('#lib/music/scan-reader.ts')).straightPdf(id, plans));
	}

	/** The scans as they were before they were straightened, as Drive has kept them. */
	function restoreOriginals(files: BoardFile[]) {
		if (files.length > 1 && !confirm(s.confirmRestoreAll(files.length))) return;
		reviseAll(files, true, s.restoring, s.restored, async ({ id }) => {
			const response = await fetch(`${endpoint}?original=${encodeURIComponent(id)}`);
			if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? t.pieceFolder.failed);
			return response.blob();
		});
	}

	function toggle(fileId: string) {
		selected = selected.includes(fileId) ? selected.filter((id) => id !== fileId) : [...selected, fileId];
	}

	// Splitting and merging: pages cut and joined in the browser (Workers on the free plan have too little CPU for it).
	type PdfLib = typeof import('@cantoo/pdf-lib');
	async function loadPdf(lib: PdfLib, fileId: string) {
		const response = await fetch(`/api/noten/${encodeURIComponent(fileId)}`);
		if (!response.ok) throw new Error(b.cantRead(allFiles.get(fileId)?.fileName ?? fileId));
		return lib.PDFDocument.load(await response.arrayBuffer(), { password: '' });
	}
	const blobOf = async (doc: import('@cantoo/pdf-lib').PDFDocument) => new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' });

	let dialog = $state<HTMLDialogElement>();
	let job = $state<
		| { kind: 'split'; file: BoardFile; pages: number; targets: { part: string; pages: string }[]; bin: boolean }
		| { kind: 'merge'; files: BoardFile[]; part: string; bin: boolean }
		| null
	>(null);
	let jobError = $state('');

	/** The file being cut, opened with pdf.js for the page previews; freed when the dialog closes. */
	let preview: import('#lib/music/score-reader.ts').OpenScore | null = null;
	/** Each part to cut out gets a colour, its pages in the preview too. */
	const HUES = [250, 25, 150, 300, 70, 190];

	async function openSplit(file: BoardFile) {
		jobError = '';
		busy = b.reading;
		try {
			const { openScore } = await import('#lib/music/score-reader.ts');
			preview = await openScore(file.id).catch(() => {
				throw new Error(b.cantRead(file.fileName));
			});
			const pages = preview.doc.numPages;
			const rows = rowsOf.get(file.id) ?? [];
			const parts = rows.length >= 2 ? rows : ['', ''];
			const ranges = evenPages(pages, parts.length);
			job = { kind: 'split', file, pages, targets: parts.map((part, i) => ({ part, pages: ranges[i] })), bin: true };
			dialog?.showModal();
		} catch (error) {
			message = { ok: false, text: (error as Error).message };
		} finally {
			busy = '';
		}
	}

	/** The page shown large to read it (null: all pages small), and how far it is zoomed in. */
	let looking = $state<number | null>(null);
	let zoom = $state(1);
	const ZOOMS = [1, 1.5, 2, 3];

	function look(page: number | null) {
		looking = page;
		zoom = 1;
	}

	/** Draws the page being read as wide as the view, times the zoom; wider scrolls sideways. */
	function bigPage(canvas: HTMLCanvasElement, { page, times }: { page: number; times: number }) {
		const open = preview;
		const width = canvas.parentElement?.clientWidth ?? 600;
		if (!open) return;
		import('#lib/music/score-reader.ts')
			.then(({ renderPage }) => renderPage(open, page + 1, canvas, Math.floor((width - 8) * times)))
			.catch((error) => console.error('A page failed to draw:', error));
	}

	/** Arrow keys turn the pages of the large view, plus and minus zoom. */
	function lookKeys(event: KeyboardEvent) {
		if (looking === null || job?.kind !== 'split') return;
		const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		if (step && looking + step >= 0 && looking + step < job.pages) {
			event.preventDefault();
			looking += step;
		} else if (event.key === '+' || event.key === '-') {
			event.preventDefault();
			zoomBy(event.key === '+' ? 1 : -1);
		}
	}

	function zoomBy(step: number) {
		zoom = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + step))];
	}

	function closeJob() {
		looking = null;
		job = null;
		preview?.destroy();
		preview = null;
	}

	/** Draws a page of the file being cut, small. */
	function thumb(canvas: HTMLCanvasElement, page: number) {
		const open = preview;
		if (!open) return;
		import('#lib/music/score-reader.ts')
			.then(({ renderPage }) => renderPage(open, page + 1, canvas, 240))
			// Drawn sharp, then as wide as its tile, landscape pages as they are.
			.then(() => {
				canvas.style.width = '';
				canvas.style.aspectRatio = 'auto';
			})
			.catch((error) => console.error('A page preview failed:', error));
	}

	/** Which part each page goes to (-1: none), as the page fields say. */
	const owners = $derived.by(() => {
		const current = job;
		if (current?.kind !== 'split') return [];
		const read = current.targets.map((target) => parsePages(target.pages, current.pages) ?? []);
		return Array.from({ length: current.pages }, (_, page) => read.findIndex((pages) => pages.includes(page)));
	});

	/** A click on a page gives it to the next part, after the last to none, and writes the page fields anew. */
	function cyclePage(page: number) {
		const current = job;
		if (current?.kind !== 'split') return;
		const next = owners[page] + 1 < current.targets.length ? owners[page] + 1 : -1;
		current.targets.forEach((target, i) => {
			const pages = (parsePages(target.pages, current.pages) ?? []).filter((each) => each !== page);
			target.pages = rangesText(i === next ? [...pages, page] : pages);
		});
	}

	function openMerge() {
		jobError = '';
		// Top to bottom as the board shows them: Flöte 1 before Flöte 2.
		const order = [...allFiles.keys()];
		const files = [...selected].sort((a, c) => order.indexOf(a) - order.indexOf(c)).map((id) => allFiles.get(id)!);
		job = { kind: 'merge', files, part: combined(files.map((file) => partOf(file.id)).filter(Boolean)), bin: false };
		dialog?.showModal();
	}

	async function runJob() {
		const current = job;
		if (!current) return;
		jobError = '';
		if (current.kind === 'split') {
			const cuts = current.targets.map((target) => ({ ...target, indices: parsePages(target.pages, current.pages) }));
			if (cuts.some((cut) => !cut.part.trim() || !cut.indices)) {
				jobError = b.checkTargets(current.pages);
				return;
			}
			// Two cuts for one part: the second would overwrite the first.
			const parts = cuts.map((cut) => cut.part.trim().toLowerCase());
			if (new Set(parts).size < parts.length) {
				jobError = b.samePart;
				return;
			}
			dialog?.close();
			await run(b.splitting, async () => {
				const lib = await import('@cantoo/pdf-lib');
				const source = await loadPdf(lib, current.file.id);
				const replaced: (string | undefined)[] = [];
				for (const cut of cuts) {
					const doc = await lib.PDFDocument.create();
					for (const page of await doc.copyPages(source, cut.indices!)) doc.addPage(page);
					replaced.push(await send(await blobOf(doc), cut.part.trim(), `${cut.part}.pdf`, [current.file.id]));
				}
				if (current.bin) await binOriginals([current.file.id], replaced);
				await post({ step: 'done' });
				return b.split(cuts.length);
			});
		} else {
			if (!current.part.trim()) {
				jobError = b.namePart;
				return;
			}
			dialog?.close();
			await run(b.merging, async () => {
				const lib = await import('@cantoo/pdf-lib');
				const doc = await lib.PDFDocument.create();
				for (const file of current.files) {
					const source = await loadPdf(lib, file.id);
					for (const page of await doc.copyPages(source, source.getPageIndices())) doc.addPage(page);
				}
				const replaced = await send(
					await blobOf(doc),
					current.part.trim(),
					`${current.part}.pdf`,
					current.files.map((file) => file.id)
				);
				if (current.bin) await binOriginals(current.files.map((file) => file.id), [replaced]);
				await post({ step: 'done' });
				selected = [];
				return b.merged(current.part.trim());
			});
		}
		job = null;
	}
</script>

{#snippet fileChip(file: BoardFile, from?: string)}
	<li class="file" class:placeholder={file.status === 'missing'} draggable={!busy} ondragstart={(event) => dragFile(event, file.id, from)}>
		<span class="grip" aria-hidden="true"><Icon name="grip" size={14} /></span>
		{#if file.status !== 'missing'}
			<input type="checkbox" checked={selected.includes(file.id)} onchange={() => toggle(file.id)} aria-label={b.select(file.fileName)} disabled={!!busy} />
		{/if}
		<span class="name">{file.fileName}</span>
		{#if file.status === 'missing'}<span class="tag missing">{b.markedMissing}</span>{/if}
		{#if crooked[file.id]}<span class="tag warn">{s.wrong(crooked[file.id].join(', '), crooked[file.id].length)}</span>{/if}
		{#if file.straightened}<span class="tag">{s.straightened}</span>{/if}
		<span class="file-actions">
			<select
				aria-label={b.moveTo(file.fileName)}
				title={b.moveTo(file.fileName)}
				disabled={!!busy}
				value=""
				onchange={(event) => {
					const part = event.currentTarget.value;
					event.currentTarget.value = '';
					if (part) assign(file.id, part, from);
				}}
			>
				<option value="">{b.move}</option>
				{#each slotTexts.filter((text) => text !== from) as text (text)}<option value={text}>{text}</option>{/each}
			</select>
			{#if file.status !== 'missing' && file.mimeType === 'application/pdf'}
				<button class="btn ghost small" type="button" disabled={!!busy} onclick={() => openSplit(file)} title={b.splitTitle(file.fileName)}>{b.splitButton}</button>
				<button class="btn ghost small" type="button" disabled={!!busy} onclick={() => (fixing = file)} title={s.title(file.fileName)}>{s.button}</button>
				{#if file.straightened}<button class="btn ghost small" type="button" disabled={!!busy} onclick={() => restoreOriginals([file])} title={s.restoreTitle(file.fileName)}>{s.restore}</button>{/if}
			{/if}
		</span>
	</li>
{/snippet}

<div class="board" class:dragging={over === 'board'} role="region" aria-label={b.title} ondragover={(event) => allowDrop(event, 'board')} ondragleave={() => (over = null)} ondrop={dropOnBoard}>
	<div class="head">
		<p class="muted">{b.lead}</p>
		<label class="btn">
			<Icon name="up" size={16} />{t.pieceFolder.choose}
			<input
				class="sr-only"
				type="file"
				accept="application/pdf,.pdf"
				multiple
				disabled={!!busy}
				onchange={(event) => {
					stage(event.currentTarget.files);
					event.currentTarget.value = '';
				}}
			/>
		</label>
		{#if scans.length}<button class="btn ghost" type="button" disabled={!!busy} title={s.allTitle} onclick={() => (fixingAll = true)}><Icon name="sparkle" size={16} />{s.allButton}</button>{/if}
		{#if straightened.length > 1}<button class="btn ghost" type="button" disabled={!!busy} onclick={() => restoreOriginals(straightened)}>{s.restoreAll(straightened.length)}</button>{/if}
	</div>

	{#if shown.fromFiles}
		<p class="msg info">
			{b.fromFiles}
			{#if canEditBesetzung}<a href="/stuecke/{encodeURIComponent(pieceId)}/bearbeiten#besetzung">{b.setBesetzung}</a>{/if}
		</p>
	{/if}

	{#if busy}<p class="msg info" role="status">{busy} {#if stoppable}<button class="btn ghost small" type="button" onclick={() => (stoppable = false)}>{s.stop}</button>{/if}</p>{/if}
	{#if message}<p class="msg {message.ok ? 'ok' : 'error'}" role={message.ok ? 'status' : 'alert'}>{#if message.ok}<Icon name="check" size={16} />{/if}{message.text}</p>{/if}

	{#if conflict}
		<div class="msg info conflict" role="alert">
			<p>{b.taken(conflict.part, conflict.taken)}</p>
			<div class="actions">
				{#if conflict.from}
					<button class="btn primary" type="button" onclick={() => assign(conflict!.fileId, conflict!.part, conflict!.from, 'swap')}>{b.swap(conflict.from)}</button>
				{/if}
				<button class="btn" type="button" onclick={() => assign(conflict!.fileId, conflict!.part, conflict!.from, 'replace')}>{b.replace}</button>
				<button class="btn" type="button" onclick={() => (conflict = null)}>{b.cancel}</button>
			</div>
		</div>
	{/if}

	{#if staged.length}
		<div class="staged">
			<h3 class="ui-label">{b.newFiles}</h3>
			<datalist id="board-parts-{pieceId}">
				{#each slotTexts as text (text)}<option value={text}></option>{/each}
			</datalist>
			<ul>
				{#each staged as item, i (item.file)}
					<li draggable="true" ondragstart={(event) => event.dataTransfer?.setData('text/x-staged', String(i))}>
						<span class="name">{item.file.name}</span>
						<Icon name="arrow" size={14} />
						<input list="board-parts-{pieceId}" bind:value={item.part} placeholder={b.whichPart} aria-label={b.partFor(item.file.name)} disabled={!!busy} />
						{#if !item.part.trim()}<span class="tag warn">{t.pieceFolder.unclear}</span>{:else if !slotTexts.includes(item.part.trim())}<span class="tag">{b.notARow}</span>{/if}
						<button class="remove" type="button" aria-label={t.pieceFolder.discard} title={t.pieceFolder.discard} disabled={!!busy} onclick={() => (staged = staged.filter((_, j) => j !== i))}>
							<Icon name="x" size={16} />
						</button>
					</li>
				{/each}
			</ul>
			<div class="actions">
				<button class="btn primary" type="button" disabled={!!busy || staged.some((item) => !item.part.trim())} onclick={uploadStaged}>
					<Icon name="up" size={16} />{t.pieceFolder.upload(staged.length)}
				</button>
				<button class="btn" type="button" disabled={!!busy} onclick={() => (staged = [])}>{t.pieceFolder.discard}</button>
			</div>
		</div>
	{/if}

	<ol class="rows">
		{#each shown.slots as slot (slot.text)}
			{@const empty = !slot.files.length}
			<li
				class="row"
				class:over={over === slot.text}
				class:empty={empty && !slot.shared.length && !slot.standIns.length}
				ondragover={(event) => {
					event.stopPropagation();
					allowDrop(event, slot.text);
				}}
				ondragleave={() => (over = null)}
				ondrop={(event) => {
					event.stopPropagation();
					dropOn(event, slot);
				}}
			>
				<div class="slot">
					<strong>{slot.text}</strong>
					{#if empty && slot.shared.length}
						<span class="tag">{b.sharedFrom(slot.shared.map((file) => file.label).join(', '))}</span>
					{:else if empty && !slot.standIns.length}
						<span class="tag missing">{b.noFile}</span>
					{/if}
					{#each slot.standIns as file (file.id)}<span class="tag">{file.label}</span>{/each}
				</div>
				{#if slot.files.length}
					<ul class="files">
						{#each slot.files as file (file.id)}{@render fileChip(file, slot.text)}{/each}
					</ul>
				{:else}
					<p class="drop-hint">{b.dropHint}</p>
				{/if}
				<div class="row-actions">
					<label class="btn ghost small">
						<Icon name="up" size={14} />{empty ? b.uploadHere : b.replaceFile}
						<input
							class="sr-only"
							type="file"
							accept="application/pdf,.pdf"
							disabled={!!busy}
							onchange={(event) => {
								const file = event.currentTarget.files?.[0];
								event.currentTarget.value = '';
								if (file) uploadTo(slot, file, !empty);
							}}
						/>
					</label>
					{#if empty && slot.kind !== 'partitur'}
						<button class="btn ghost small" type="button" disabled={!!busy} onclick={() => markMissing(slot)}>{b.markMissing}</button>
					{/if}
				</div>
			</li>
		{/each}
	</ol>

	{#if shown.loose.length}
		<div class="loose">
			<h3 class="ui-label">{b.loose}</h3>
			<p class="muted">{b.looseLead}</p>
			<ul class="files">
				{#each shown.loose as file (file.id)}
					{@render fileChip(file)}
					<li class="why">
						{#if file.reason === 'unread'}
							{b.unread}
						{:else}
							{b.unlisted(file.voices ?? file.label)}
							{#if canEditBesetzung && file.voices}
								<button class="btn ghost small" type="button" disabled={!!busy} onclick={() => addToBesetzung(file.voices!)}><Icon name="plus" size={14} />{b.addVoice}</button>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if selected.length}
		<div class="selection" role="status">
			<span>{b.selected(selected.length)}</span>
			<button class="btn primary" type="button" disabled={!!busy || selected.length < 2} onclick={openMerge}>{b.mergeButton}</button>
			<button class="btn" type="button" onclick={() => (selected = [])}>{b.clear}</button>
		</div>
	{/if}
</div>

{#if fixing}
	{@const file = fixing}
	{#await import('./ScanFix.svelte') then { default: ScanFix }}
		<ScanFix {file} onsave={(pdf) => saveStraight(file, pdf)} onclose={() => (fixing = null)} />
	{:catch}
		<p class="msg error" role="alert">{b.cantRead(file.fileName)}</p>
	{/await}
{/if}

{#if fixingAll}
	{#await import('./ScanFixAll.svelte') then { default: ScanFixAll }}
		<ScanFixAll files={scans} onlooked={(id, pages) => (pages.length ? (crooked[id] = pages) : delete crooked[id])} onsave={saveAllStraight} onclose={() => (fixingAll = false)} />
	{:catch}
		<p class="msg error" role="alert">{t.pieceFolder.failed}</p>
	{/await}
{/if}

<dialog
	bind:this={dialog}
	class="job"
	aria-labelledby="board-job-title"
	onclose={closeJob}
	oncancel={(event) => {
		// Escape in the large view goes back to all pages, not out of the dialog.
		if (looking !== null) {
			event.preventDefault();
			look(null);
		}
	}}
>
	{#if job?.kind === 'split'}
		<h2 id="board-job-title">{b.splitTitle(job.file.fileName)}</h2>
		<p class="muted">{b.splitLead(job.pages)} {b.pageHint}</p>
		{#if looking !== null}
			{@const owner = owners[looking]}
			<!-- The keys turn pages for whoever is in the reader; every one has its button in the bar. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<section class="reader" aria-label={b.pageOf(looking + 1, job.pages)} tabindex="0" onkeydown={lookKeys} {@attach (node) => node.focus()}>
				<div class="reader-bar">
					<button class="btn ghost small" type="button" onclick={() => look(null)}><Icon name="back" size={14} />{b.allPages}</button>
					<span class="reader-nav">
						<button class="icon-btn" type="button" aria-label={b.prevPage} title={b.prevPage} disabled={looking === 0} onclick={() => looking !== null && (looking -= 1)}><Icon name="back" size={16} /></button>
						<span>{b.pageOf(looking + 1, job.pages)}</span>
						<button class="icon-btn" type="button" aria-label={b.nextPage} title={b.nextPage} disabled={looking === job.pages - 1} onclick={() => looking !== null && (looking += 1)}><Icon name="chevron" size={16} /></button>
					</span>
					<span class="reader-nav">
						<button class="icon-btn" type="button" aria-label={b.zoomOut} title={b.zoomOut} disabled={zoom === ZOOMS[0]} onclick={() => zoomBy(-1)}><Icon name="minus" size={16} /></button>
						<span>{Math.round(zoom * 100)} %</span>
						<button class="icon-btn" type="button" aria-label={b.zoomIn} title={b.zoomIn} disabled={zoom === ZOOMS[ZOOMS.length - 1]} onclick={() => zoomBy(1)}><Icon name="plus" size={16} /></button>
					</span>
					<button
						type="button"
						class="goes-to"
						class:unused={owner < 0}
						style="--hue: {HUES[owner % HUES.length] ?? 0}"
						aria-label={b.pageGoesTo(looking + 1, owner < 0 ? '' : job.targets[owner].part)}
						onclick={() => looking !== null && cyclePage(looking)}
					>
						{owner < 0 ? b.noPart : job.targets[owner].part || `${b.part} ${owner + 1}`}
					</button>
				</div>
				<div class="reader-page" style="--hue: {HUES[owner % HUES.length] ?? 0}" class:unused={owner < 0}>
					{#key `${looking}:${zoom}`}
						<canvas use:bigPage={{ page: looking, times: zoom }}></canvas>
					{/key}
				</div>
			</section>
		{:else}
			<ol class="thumbs">
				{#each owners as owner, page (page)}
					<li>
						<button
							type="button"
							class="thumb"
							class:unused={owner < 0}
							style="--hue: {HUES[owner % HUES.length] ?? 0}"
							aria-label={b.pageGoesTo(page + 1, owner < 0 ? '' : job.targets[owner].part)}
							onclick={() => cyclePage(page)}
						>
							<canvas use:thumb={page}></canvas>
							<span class="page-no">{page + 1}</span>
							<span class="goes">{owner < 0 ? b.noPart : job.targets[owner].part || `${b.part} ${owner + 1}`}</span>
						</button>
						<button class="lens" type="button" aria-label={b.lookAt(page + 1)} title={b.lookAt(page + 1)} onclick={() => look(page)}><Icon name="search" size={14} /></button>
					</li>
				{/each}
			</ol>
		{/if}
		<datalist id="board-job-parts-{pieceId}">
			{#each slotTexts as text (text)}<option value={text}></option>{/each}
		</datalist>
		<ul class="targets">
			{#each job.targets as target, i (i)}
				<li style="--hue: {HUES[i % HUES.length]}">
					<span class="swatch" aria-hidden="true"></span>
					<label class="field">{b.part}<input list="board-job-parts-{pieceId}" bind:value={target.part} /></label>
					<label class="field pages">{b.pages}<input bind:value={target.pages} inputmode="numeric" placeholder="1-2" /></label>
					{#if job.targets.length > 2}
						<button class="remove" type="button" aria-label={b.removeTarget} title={b.removeTarget} onclick={() => job?.kind === 'split' && job.targets.splice(i, 1)}><Icon name="x" size={16} /></button>
					{/if}
				</li>
			{/each}
		</ul>
		<button class="btn ghost small" type="button" onclick={() => job?.kind === 'split' && job.targets.push({ part: '', pages: '' })}><Icon name="plus" size={14} />{b.addTarget}</button>
		<label class="check"><input type="checkbox" bind:checked={job.bin} />{b.binOriginal}</label>
	{:else if job?.kind === 'merge'}
		<h2 id="board-job-title">{b.mergeTitle(job.files.length)}</h2>
		<ol class="order">
			{#each job.files as file (file.id)}<li>{file.fileName}</li>{/each}
		</ol>
		<datalist id="board-job-parts-{pieceId}">
			{#each slotTexts as text (text)}<option value={text}></option>{/each}
		</datalist>
		<label class="field">{b.mergedPart}<input list="board-job-parts-{pieceId}" bind:value={job.part} /></label>
		<label class="check"><input type="checkbox" bind:checked={job.bin} />{b.binOriginals}</label>
	{/if}
	{#if jobError}<p class="msg error" role="alert">{jobError}</p>{/if}
	<div class="actions">
		<button class="btn primary" type="button" onclick={runJob}>{job?.kind === 'merge' ? b.mergeButton : b.splitButton}</button>
		<button class="btn" type="button" onclick={() => dialog?.close()}>{b.cancel}</button>
	</div>
</dialog>

<style>
	.board {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3);
		border: 2px dashed var(--hairline);
		border-radius: var(--radius-m);
	}
	.board.dragging {
		border-color: var(--accent);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	.head p {
		margin: 0;
		flex: 1 1 16rem;
	}
	label.btn {
		cursor: pointer;
	}
	ol,
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows {
		display: grid;
		gap: var(--space-2);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(6rem, 9rem) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		transition: background var(--fast) var(--ease);
	}
	.row.empty {
		border-style: dashed;
	}
	.row.over {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.slot {
		display: grid;
		gap: 0.15rem;
		justify-items: start;
	}
	.files {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
	}
	.file {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		min-width: 0;
		cursor: grab;
	}
	.file.placeholder .name {
		color: var(--text-muted);
	}
	.grip {
		display: grid;
		color: var(--text-muted);
	}
	.name {
		overflow-wrap: anywhere;
		min-width: 0;
	}
	.file-actions {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: end;
		gap: 0.35rem;
		margin-left: auto;
	}
	.file-actions select {
		max-width: 9rem;
	}
	.drop-hint {
		margin: 0;
		color: var(--text-muted);
		font-size: 0.9em;
	}
	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		justify-content: end;
	}
	.btn.small {
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		font-size: 0.9em;
	}
	.tag {
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		font-size: var(--text-2xs);
		font-weight: 600;
		color: var(--text-muted);
		background: color-mix(in oklab, var(--text-muted) 12%, transparent);
	}
	/* Small text on a tint: mixed toward the text colour so it keeps its contrast in both themes. */
	.tag.missing {
		color: color-mix(in oklab, var(--danger) 70%, var(--text));
		background: color-mix(in oklab, var(--danger) 12%, transparent);
	}
	.tag.warn {
		color: color-mix(in oklab, var(--warn) 60%, var(--text));
		background: color-mix(in oklab, var(--warn) 14%, transparent);
	}
	.staged,
	.loose {
		display: grid;
		gap: var(--space-2);
	}
	.staged h3,
	.loose h3,
	.loose p {
		margin: 0;
	}
	.staged li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		cursor: grab;
	}
	.staged input {
		flex: 1 1 10rem;
	}
	.why {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin: -0.2rem 0 0.4rem 1.6rem;
		font-size: 0.9em;
		color: var(--text-muted);
	}
	.remove {
		background: none;
		border: 0;
		padding: 0.5rem;
		cursor: pointer;
		color: inherit;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.conflict p {
		margin: 0 0 var(--space-2);
	}
	.selection {
		position: sticky;
		bottom: var(--space-2);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-m);
		background: var(--surface, Canvas);
		box-shadow: 0 2px 12px color-mix(in oklab, black 18%, transparent);
	}
	.selection span {
		margin-right: auto;
	}
	.job {
		width: min(46rem, calc(100vw - 2rem));
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-4);
		color: inherit;
		background: var(--surface, Canvas);
	}
	.job[open] {
		display: grid;
		gap: var(--space-3);
	}
	.job h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.targets {
		display: grid;
		gap: var(--space-2);
	}
	.targets li {
		display: grid;
		grid-template-columns: auto 1fr 6rem auto;
		align-items: end;
		gap: var(--space-2);
	}
	.swatch {
		align-self: center;
		width: 0.9rem;
		height: 0.9rem;
		margin-top: 1.4rem;
		border-radius: 50%;
		background: oklch(62% 0.15 var(--hue));
	}
	.thumbs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: var(--space-2);
		max-height: 50vh;
		overflow-y: auto;
		padding: 0.25rem;
	}
	.thumb {
		position: relative;
		display: grid;
		gap: 0.25rem;
		width: 100%;
		padding: 0.3rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.thumb.unused {
		border-color: var(--hairline);
		opacity: 0.55;
	}
	.thumb canvas {
		width: 100%;
		height: auto;
		aspect-ratio: 1 / 1.414;
		background: white;
	}
	.page-no {
		position: absolute;
		top: 0.4rem;
		left: 0.4rem;
		padding: 0 0.35rem;
		border-radius: 999px;
		font-size: var(--text-2xs);
		font-weight: 700;
		color: white;
		background: oklch(45% 0.12 var(--hue));
	}
	.thumb.unused .page-no {
		background: var(--text-muted);
	}
	.thumbs li {
		position: relative;
	}
	.lens {
		position: absolute;
		top: 0.45rem;
		right: 0.45rem;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border: 1px solid var(--hairline);
		border-radius: 50%;
		background: var(--surface);
		color: inherit;
		cursor: zoom-in;
	}
	.lens:hover,
	.lens:focus-visible {
		background: var(--surface-2, var(--surface));
		border-color: currentColor;
	}
	.reader {
		display: grid;
		gap: var(--space-2);
		outline: none;
	}
	.reader-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	.reader-nav {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}
	.icon-btn {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		background: var(--surface);
		color: inherit;
		cursor: pointer;
	}
	.icon-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.goes-to {
		margin-left: auto;
		padding: 0.25rem 0.75rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: 999px;
		background: var(--surface);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.goes-to.unused {
		border-color: var(--hairline);
	}
	.reader-page {
		max-height: 60vh;
		overflow: auto;
		padding: 0.25rem;
		border: 3px solid oklch(62% 0.15 var(--hue));
		border-radius: var(--radius-m);
	}
	.reader-page.unused {
		border-color: var(--hairline);
	}
	.reader-page canvas {
		display: block;
		background: white;
	}
	.goes {
		font-size: var(--text-2xs);
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.order {
		list-style: decimal;
		padding-left: 1.5rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	@media (max-width: 40rem) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
		.row-actions {
			justify-content: start;
		}
	}
</style>
