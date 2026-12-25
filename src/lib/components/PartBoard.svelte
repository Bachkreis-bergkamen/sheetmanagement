<script lang="ts">
	import { config } from '#lib/config/index.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { cutPages, joinPdfs, openPdf } from '#lib/music/board/pdf-pages.ts';
	import type { Cut } from '#lib/music/board/split-plan.ts';
	import { BoardWork } from '#lib/music/board/work.svelte.ts';
	import { readInstrumentation, writeInstrumentation } from '#lib/music/instrumentation.ts';
	import type { Board, BoardFile, BoardSlot } from '#lib/music/part-board.ts';
	import type { PagePlan } from '#lib/music/scan-fix.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import Icon from './Icon.svelte';
	import BoardFileItem from './part-board/BoardFileItem.svelte';
	import BoardRow from './part-board/BoardRow.svelte';
	import { dropped } from './part-board/drag.ts';
	import MergeDialog from './part-board/MergeDialog.svelte';
	import SplitDialog from './part-board/SplitDialog.svelte';
	import StagedFiles, { type Staged } from './part-board/StagedFiles.svelte';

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
	const work = new BoardWork(() => ({ pieceId, board, maxBytes }));
	const busy = $derived(!!work.busy);
	const shown = $derived(work.board);

	/** Files from the computer hang over the board, not over a row. */
	let dragging = $state(false);
	/** A move onto a row that has a file already: swap, replace or leave it. */
	let conflict = $state<{ fileId: string; part: string; from?: string; taken: string } | null>(null);
	let staged = $state<Staged[]>([]);
	let selected = $state<string[]>([]);
	let splitting = $state.raw<{ file: BoardFile; preview: OpenScore } | null>(null);
	let merging = $state.raw<BoardFile[] | null>(null);
	/** The scan being straightened (#455). */
	let fixing = $state<BoardFile | null>(null);
	/** The whole piece being looked through, to straighten it in one go. */
	let fixingAll = $state(false);

	const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
	const rows = $derived(shown.slots.map((slot) => slot.text));
	/** Every file once, top to bottom as the board shows them. */
	const allFiles = $derived(new Map<string, BoardFile>([...shown.slots.flatMap((slot) => slot.files), ...shown.loose].map((file) => [file.id, file])));
	const scans = $derived([...allFiles.values()].filter((file) => file.status !== 'missing' && file.mimeType === 'application/pdf'));
	const straightened = $derived(scans.filter((file) => file.straightened));

	/** The rows a file is on, to know where a cut or joined file came from. */
	const rowsOf = (fileId: string) => shown.slots.filter((slot) => slot.files.some((file) => file.id === fileId)).map((slot) => slot.text);
	/** "Flöte 1" and "Flöte 2" → "Flöte 1 & 2": what a file for several rows is called. */
	const combined = (parts: string[]) => writeInstrumentation(readInstrumentation(parts.join('; '), config));
	const partOf = (fileId: string) => {
		const own = rowsOf(fileId);
		if (own.length) return own.includes('Partitur') ? 'Partitur' : combined(own);
		return shown.loose.find((file) => file.id === fileId)?.voices ?? '';
	};

	/** PDFs from the computer onto the board: the parts the app reads from their names, to check before uploading. */
	async function stage(files: FileList | File[] | null | undefined, part?: string) {
		const all = [...(files ?? [])];
		const pdfs = all.filter(isPdf);
		work.message = all.length > pdfs.length ? { ok: false, text: t.pieceFolder.notPdf(all.filter((file) => !isPdf(file)).map((file) => file.name).join(', ')) } : null;
		if (!pdfs.length) return;
		if (part !== undefined) {
			staged = [...staged, ...pdfs.map((file) => ({ file, part }))];
			return;
		}
		try {
			const answer = await work.post<{ files: { part?: string }[] }>({ step: 'names', names: pdfs.map((file) => file.name) });
			staged = [...staged, ...pdfs.map((file, i) => ({ file, part: answer.files[i]?.part ?? '' }))];
		} catch (error) {
			work.fail(error);
		}
	}

	function uploadStaged() {
		const files = staged;
		work.run(b.uploading, async () => {
			const failed: string[] = [];
			const left: typeof files = [];
			for (const [i, item] of files.entries()) {
				work.busy = t.pieceFolder.uploading(i + 1, files.length);
				try {
					await work.send(item.file, item.part, item.file.name);
				} catch (error) {
					console.error(error);
					failed.push(`${item.file.name} (${(error as Error).message})`);
					left.push(item);
				}
			}
			await work.post({ step: 'done' });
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
		work.run(b.uploadingTo(slot.text), async () => {
			await work.send(file, slot.text, file.name, replace ? slot.files.map((own) => own.id) : []);
			await work.post({ step: 'done' });
			return b.uploadedTo(slot.text);
		});
	}

	function assign(fileId: string, part: string, from?: string, then?: 'swap' | 'replace') {
		if (from === part) return;
		work.run(b.moving, async () => {
			const answer = await work.post<{ name: string; taken?: string }>({ step: 'assign', fileId, part, from, then });
			if (answer.taken) {
				conflict = { fileId, part, from, taken: answer.taken };
				return;
			}
			conflict = null;
			return b.renamed(answer.name);
		});
	}

	function dropOn(event: DragEvent, slot: BoardSlot) {
		const { file, staged: index, files } = dropped(event);
		if (file) return assign(file.fileId, slot.text, file.from);
		if (index !== undefined) {
			if (staged[index]) staged[index].part = slot.text;
			return;
		}
		const pdfs = files.filter(isPdf);
		if (pdfs.length === 1) uploadTo(slot, pdfs[0]);
		else if (pdfs.length) stage(pdfs, slot.text);
	}

	function markMissing(slot: BoardSlot) {
		work.run(b.marking, async () => t.pieceFolder.placeholderCreated((await work.post<{ name: string }>({ step: 'placeholder', part: slot.text })).name));
	}

	function addToBesetzung(voices: string) {
		work.run(b.addingVoice, async () => {
			await work.post({ step: 'besetzung', voices });
			return b.voiceAdded(voices);
		});
	}

	function toggle(fileId: string) {
		selected = selected.includes(fileId) ? selected.filter((id) => id !== fileId) : [...selected, fileId];
	}

	async function openSplit(file: BoardFile) {
		work.busy = b.reading;
		try {
			const { openScore } = await import('#lib/music/score-reader.ts');
			splitting = { file, preview: await openScore(file.id) };
		} catch (error) {
			console.error(error);
			work.message = { ok: false, text: b.cantRead(file.fileName) };
		} finally {
			work.busy = '';
		}
	}

	function split(file: BoardFile, cuts: Cut[], bin: boolean) {
		work.run(b.splitting, async () => {
			const source = await openPdf(await work.read(file));
			const replaced: (string | undefined)[] = [];
			for (const cut of cuts) replaced.push(await work.send(await cutPages(source, cut.pages), cut.part, `${cut.part}.pdf`, [file.id]));
			if (bin) await work.binOriginals([file.id], replaced);
			await work.post({ step: 'done' });
			return b.split(cuts.length);
		});
	}

	function merge(files: BoardFile[], part: string, bin: boolean) {
		work.run(b.merging, async () => {
			const ids = files.map((file) => file.id);
			const replaced = await work.send(await joinPdfs(files, (file) => work.read(file)), part, `${part}.pdf`, ids);
			if (bin) await work.binOriginals(ids, [replaced]);
			await work.post({ step: 'done' });
			selected = [];
			return b.merged(part);
		});
	}

	function saveAllStraight(files: { id: string; fileName: string; plans: PagePlan[] }[]) {
		fixingAll = false;
		work.reviseAll(files, false, s.savingFile, s.savedAll, async ({ id, plans }) => (await import('#lib/music/scan-reader.ts')).straightPdf(id, plans));
	}

	/** The scans as they were before they were straightened. */
	function restoreOriginals(files: BoardFile[]) {
		if (files.length > 1 && !confirm(s.confirmRestoreAll(files.length))) return;
		work.reviseAll(files, true, s.restoring, s.restored, (file) => work.original(file));
	}
</script>

{#snippet fileItem(file: BoardFile, slot?: BoardSlot)}
	{@const from = slot?.text}
	<BoardFileItem
		{file}
		{from}
		{rows}
		disabled={busy}
		merging={selected.length > 0}
		selected={selected.includes(file.id)}
		crooked={work.crooked[file.id]}
		ontoggle={() => toggle(file.id)}
		onmove={(part) => assign(file.id, part, from)}
		onsplit={() => openSplit(file)}
		onfix={() => (fixing = file)}
		onrestore={() => restoreOriginals([file])}
		onreplace={slot?.files.length === 1 ? (pdf) => uploadTo(slot, pdf, true) : undefined}
	/>
{/snippet}

<div
	class="board"
	class:dragging
	role="region"
	aria-label={b.title}
	ondragover={(event) => {
		event.preventDefault();
		dragging = true;
	}}
	ondragleave={() => (dragging = false)}
	ondrop={(event) => {
		event.preventDefault();
		dragging = false;
		if (event.dataTransfer?.files.length) stage(event.dataTransfer.files);
	}}
>
	<div class="head">
		<p class="muted">{b.lead}</p>
		<label class="btn">
			<Icon name="up" size={16} />{t.pieceFolder.choose}
			<input
				class="sr-only"
				type="file"
				accept="application/pdf,.pdf"
				multiple
				disabled={busy}
				onchange={(event) => {
					stage(event.currentTarget.files);
					event.currentTarget.value = '';
				}}
			/>
		</label>
		{#if scans.length}<button class="btn ghost" type="button" disabled={busy} title={s.allTitle} onclick={() => (fixingAll = true)}><Icon name="sparkle" size={16} />{s.allButton}</button>{/if}
		{#if straightened.length > 1}<button class="btn ghost" type="button" disabled={busy} onclick={() => restoreOriginals(straightened)}>{s.restoreAll(straightened.length)}</button>{/if}
	</div>

	{#if shown.fromFiles}
		<p class="msg info">
			<span>{b.fromFiles} {#if canEditBesetzung}<a href="/stuecke/{encodeURIComponent(pieceId)}/bearbeiten#besetzung">{b.setBesetzung}</a>{/if}</span>
		</p>
	{/if}

	{#if busy}<p class="msg info" role="status">{work.busy} {#if work.stoppable}<button class="btn ghost small" type="button" onclick={() => (work.stoppable = false)}>{s.stop}</button>{/if}</p>{/if}
	{#if work.message}<p class="msg {work.message.ok ? 'ok' : 'error'}" role={work.message.ok ? 'status' : 'alert'}>{#if work.message.ok}<Icon name="check" size={16} />{/if}{work.message.text}</p>{/if}

	{#if conflict}
		{@const { fileId, part, from, taken } = conflict}
		<div class="msg info conflict" role="alert">
			<p>{b.taken(part, taken)}</p>
			<div class="actions">
				{#if from}<button class="btn primary" type="button" onclick={() => assign(fileId, part, from, 'swap')}>{b.swap(from)}</button>{/if}
				<button class="btn ghost" type="button" onclick={() => assign(fileId, part, from, 'replace')}>{b.replace}</button>
				<button class="btn ghost" type="button" onclick={() => (conflict = null)}>{b.cancel}</button>
			</div>
		</div>
	{/if}

	{#if staged.length}<StagedFiles bind:staged {rows} disabled={busy} onupload={uploadStaged} />{/if}

	<ol class="rows">
		{#each shown.slots as slot (slot.text)}
			<BoardRow {slot} disabled={busy} ondrop={(event) => dropOn(event, slot)} onupload={(file) => uploadTo(slot, file, slot.files.length > 0)} onmissing={() => markMissing(slot)}>
				{#snippet files()}
					{#each slot.files as file (file.id)}{@render fileItem(file, slot)}{/each}
				{/snippet}
			</BoardRow>
		{/each}
	</ol>

	{#if shown.loose.length}
		<div class="loose">
			<h3 class="ui-label">{b.loose}</h3>
			<p class="muted">{b.looseLead}</p>
			<ul>
				{#each shown.loose as file (file.id)}
					{@render fileItem(file)}
					<li class="why">
						{#if file.reason === 'unread'}
							{b.unread}
						{:else}
							{b.unlisted(file.voices ?? file.label)}
							{#if canEditBesetzung && file.voices}
								<button class="btn ghost small" type="button" disabled={busy} onclick={() => addToBesetzung(file.voices!)}><Icon name="plus" size={14} />{b.addVoice}</button>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if selected.length}
		<div class="selection" role="status">
			<span>{b.selected(selected.length)}{#if selected.length < 2}. {b.mergeHint}{/if}</span>
			<button class="btn primary" type="button" disabled={busy || selected.length < 2} onclick={() => (merging = [...allFiles.values()].filter((file) => selected.includes(file.id)))}>{b.mergeButton}</button>
			<button class="btn ghost" type="button" onclick={() => (selected = [])}>{b.clear}</button>
		</div>
	{/if}
</div>

{#if splitting}
	{@const { file, preview } = splitting}
	<SplitDialog fileName={file.fileName} {preview} parts={rowsOf(file.id)} {rows} onsplit={(cuts, bin) => split(file, cuts, bin)} onclose={() => (splitting = null)} />
{/if}

{#if merging}
	{@const files = merging}
	<MergeDialog {files} suggested={combined(files.map((file) => partOf(file.id)).filter(Boolean))} {rows} onmerge={(part, bin) => merge(files, part, bin)} onclose={() => (merging = null)} />
{/if}

{#if fixing}
	{@const file = fixing}
	{#await import('./ScanFix.svelte') then { default: ScanFix }}
		<ScanFix
			{file}
			onsave={(pdf) => {
				// First: `file` is gone once nothing is being fixed.
				work.revise(file, pdf);
				fixing = null;
			}}
			onclose={() => (fixing = null)}
		/>
	{:catch}
		<p class="msg error" role="alert">{b.cantRead(file.fileName)}</p>
	{/await}
{/if}

{#if fixingAll}
	{#await import('./ScanFixAll.svelte') then { default: ScanFixAll }}
		<ScanFixAll files={scans} onlooked={(id, pages) => (pages.length ? (work.crooked[id] = pages) : delete work.crooked[id])} onsave={saveAllStraight} onclose={() => (fixingAll = false)} />
	{:catch}
		<p class="msg error" role="alert">{t.pieceFolder.failed}</p>
	{/await}
{/if}

<style>
	.board {
		display: grid;
		/* Never wider than its place, whatever the names or the font inside. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}
	.board.dragging .rows {
		outline: 2px dashed var(--accent);
		outline-offset: 2px;
	}
	/* Easier to hit than the small buttons elsewhere. */
	.board :global(.btn.small) {
		min-height: 2.75rem;
		padding-inline: 0.75rem;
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
	/* Long labels wrap: how wide they run depends on the device's font. */
	.head .btn,
	.conflict .btn {
		height: auto;
		min-height: var(--tap);
		white-space: normal;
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
		grid-template-columns: minmax(0, 1fr);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-l);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.loose {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	.loose h3,
	.loose p {
		margin: 0;
	}
	.loose ul {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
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
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.msg a {
		color: var(--accent);
		text-decoration: underline;
	}
	/* The question above its answers: side by side, a phone has no room for either. */
	.conflict {
		display: grid;
	}
	.conflict p {
		margin: 0;
		overflow-wrap: anywhere;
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
</style>
