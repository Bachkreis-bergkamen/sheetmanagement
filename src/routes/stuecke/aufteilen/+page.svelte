<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SplitDialog from '#lib/components/part-board/SplitDialog.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';
	import type { Cut } from '#lib/music/board/split-plan.ts';
	import { isRename } from '#lib/music/board/split-proposal.ts';
	import { BoardWork, type Leftover } from '#lib/music/board/work.svelte.ts';
	import { parsePages } from '#lib/music/page-ranges.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';

	/**
	 * Percussion piles cut into parts: this page draws the tops of their pages for an assistant,
	 * shows what it proposes, and cuts the files once a person accepts. PDFs are only ever opened
	 * in the browser.
	 */
	let { data } = $props();
	const tx = t.partSplits;
	type Proposal = (typeof data.proposals)[number];

	const SHEET = '/stuecke/aufteilen/bogen';
	const MAX_BYTES = 200 * 1024 * 1024;

	/** What is running, for the status line; empty: nothing. */
	let busy = $state('');
	let message = $state<{ ok: boolean; text: string } | null>(null);
	/** Old files that couldn't go to the bin, for the message at the end. */
	let notes: string[] = [];
	let stopped = $state(false);
	let preparing = $state(false);
	/** Parts that take the place of the file there is, as "<file id>/<part>". */
	let replacing = $state<string[]>([]);
	let changing = $state.raw<{ proposal: Proposal; preview: OpenScore } | null>(null);

	const sure = $derived(data.proposals.filter((proposal) => !proposal.unsure && proposal.parts.every((part) => part.name && !part.exists)));

	async function send(path: string, init: RequestInit) {
		const response = await fetch(path, init);
		if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? tx.saveFailed);
	}

	/** One file after the other; what fails is named at the end and the rest goes on. */
	async function each<T extends { title: string; fileName: string }>(files: T[], label: (n: number, all: number, title: string) => string, work: (file: T) => Promise<void>) {
		const failed: string[] = [];
		let done = 0;
		stopped = false;
		message = null;
		notes = [];
		for (const [i, file] of files.entries()) {
			if (stopped) break;
			busy = label(i + 1, files.length, file.title);
			try {
				await work(file);
				done++;
			} catch (error) {
				console.error(error);
				failed.push(`${file.fileName} (${(error as Error).message})`);
			}
		}
		await invalidateAll();
		busy = '';
		return { done, failed: failed.join(', ') };
	}

	async function prepare() {
		preparing = true;
		const { drawSplitSheet } = await import('#lib/music/split-sheet.ts');
		const { failed } = await each(data.toPrepare, tx.preparing, async ({ id, modified }) => {
			const { pages, image } = await drawSplitSheet(id);
			await send(`${SHEET}?${new URLSearchParams({ datei: id, stand: modified, seiten: String(pages) })}`, { method: 'PUT', body: image ?? new Blob() });
		});
		preparing = false;
		if (failed) message = { ok: false, text: tx.notPrepared(failed) };
	}

	const finish = ({ pieceId, id }: Proposal, parts: string[], kept = false) =>
		send(SHEET, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pieceId, fileId: id, parts, kept }) });

	async function cut(proposal: Proposal, cuts: (Cut & { replaces?: string })[], all: string[], bin = true) {
		let left: Leftover = { kept: false, note: '' };
		const work = new BoardWork(() => ({ pieceId: proposal.pieceId, board: { slots: [], loose: [], fromFiles: false }, maxBytes: MAX_BYTES }));
		if (isRename(cuts, proposal.pages) && !cuts[0].replaces && bin) {
			const { taken } = await work.post<{ taken?: string }>({ step: 'assign', fileId: proposal.id, part: cuts[0].part });
			if (taken) throw new Error(t.pieceFolder.board.taken(cuts[0].part, taken));
		} else {
			// The part that takes over the file itself comes last: should one before it fail, the pages are all still there.
			const own = (part: string) => proposal.parts.some((each) => each.part === part && each.name === proposal.fileName);
			try {
				left = await work.cut(proposal, [...cuts].sort((a, b) => Number(own(a.part)) - Number(own(b.part))), bin);
			} finally {
				// Also after a failure: what is already in the folder then shows as there, and another try goes on from it.
				await work.post({ step: 'done' }).catch((error) => console.error(error));
			}
		}
		await finish(proposal, all, left.kept);
		if (left.note) notes.push(left.note);
	}

	const keyOf = (proposal: Proposal, part: string) => `${proposal.id}/${part}`;

	/** What accepting a proposal cuts: a part that is there already only when it is to be replaced. */
	const cutsFor = (proposal: Proposal) =>
		proposal.parts.flatMap(({ part, pages, exists }) => (exists && !replacing.includes(keyOf(proposal, part)) ? [] : [{ part, pages: parsePages(pages, proposal.pages) ?? [], replaces: exists?.id }]));

	async function take(proposals: Proposal[]) {
		if (proposals.length > 1 && !confirm(tx.confirmAll(proposals.length))) return;
		report(await each(proposals, tx.working, (proposal) => cut(proposal, cutsFor(proposal), proposal.parts.map(({ part }) => part))));
	}

	function report({ done, failed }: { done: number; failed: string }) {
		message = failed || done ? { ok: !failed, text: [failed ? tx.failed(failed) : tx.done(done), ...notes].join(' ') } : null;
	}

	async function change(proposal: Proposal) {
		busy = t.pieceFolder.board.reading;
		message = null;
		try {
			const { openScore } = await import('#lib/music/score-reader.ts');
			changing = { proposal, preview: await openScore(proposal.id) };
		} catch (error) {
			console.error(error);
			message = { ok: false, text: t.pieceFolder.board.cantRead(proposal.fileName) };
		} finally {
			busy = '';
		}
	}

	async function takeChanged(proposal: Proposal, cuts: Cut[], bin: boolean) {
		report(await each([proposal], tx.working, () => cut(proposal, cuts, cuts.map(({ part }) => part), bin)));
	}

	async function keep(proposal: Proposal) {
		const { failed } = await each([proposal], () => proposal.title, () => finish(proposal, []));
		if (failed) message = { ok: false, text: tx.saveFailed };
	}
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/namen', label: t.naming.title }]} />
<PageHeader title={tx.title} lead={tx.lead} />

{#if busy}
	<p class="msg info" role="status">
		{busy}
		{#if preparing}<button class="btn ghost small" type="button" onclick={() => (stopped = true)} disabled={stopped}>{tx.stop}</button>{/if}
	</p>
{:else if message}
	<p class="msg {message.ok ? 'ok' : 'error'}" role={message.ok ? 'status' : 'alert'}>{message.text}</p>
{/if}

{#if !data.enabled}
	<p class="msg info">{tx.notSetUp}</p>
{:else if !data.toPrepare.length && !data.waiting && !data.proposals.length}
	<p class="msg ok"><Icon name="check" size={16} />{tx.nothing}</p>
{:else}
	{#if data.toPrepare.length}
		<section class="ui-card">
			<h2>{tx.prepareTitle}</h2>
			<p>{tx.prepareLead(data.toPrepare.length)} {tx.prepareHint}</p>
			<button class="btn" type="button" onclick={prepare} disabled={!!busy}>{tx.prepare}</button>
		</section>
	{/if}

	{#if data.waiting}
		<section class="ui-card">
			<h2>{tx.askTitle}</h2>
			<p><strong>{tx.waiting(data.waiting)}</strong> {tx.askLead}</p>
			<button class="btn secondary" type="button" onclick={() => invalidateAll()} disabled={!!busy}><Icon name="refresh" size={16} />{tx.reload}</button>
		</section>
	{/if}

	{#if data.proposals.length}
		<div class="check">
			<h2>{tx.checkTitle}</h2>
			<p class="ui-hint">{tx.checkLead}</p>
			{#if sure.length > 1}<button class="btn" type="button" onclick={() => take(sure)} disabled={!!busy}><Icon name="check" size={16} />{tx.takeAll(sure.length)}</button>{/if}
		</div>
		<ul class="proposals">
			{#each data.proposals as proposal (proposal.id)}
				{@const cuts = cutsFor(proposal)}
				<li class="ui-card">
					<header>
						<h3><a href="/stuecke/{encodeURIComponent(proposal.pieceId)}/noten">{proposal.title}</a></h3>
						<span class="ui-hint">{proposal.fileName}</span>
						{#if proposal.unsure}<span class="tag unsure">{tx.unsure}</span>{/if}
					</header>
					{#if proposal.note}<p class="note">{proposal.note}</p>{/if}
					<a class="sheet" href="{SHEET}?datei={encodeURIComponent(proposal.id)}" target="_blank"><img src="{SHEET}?datei={encodeURIComponent(proposal.id)}" alt={tx.sheet(proposal.fileName)} loading="lazy" /></a>
					<ul class="parts">
						{#each proposal.parts as { part, pages, exists } (part)}
							<li>
								<strong>{part}</strong>
								<span>{tx.pages(pages)}</span>
								{#if exists}
									<span class="ui-hint">{tx.exists}</span>
									<label><input type="checkbox" bind:group={replacing} value={keyOf(proposal, part)} />{tx.replace}</label>
								{/if}
							</li>
						{/each}
						{#if proposal.leaveOut}<li class="out"><strong>{tx.leftOut}</strong><span>{tx.pages(proposal.leaveOut)}</span></li>{/if}
					</ul>
					{#if !cuts.length}<p class="ui-hint">{tx.nothingNew}</p>{:else if isRename(cuts, proposal.pages)}<p class="ui-hint">{tx.onlyRename}</p>{/if}
					<div class="actions">
						<button class="btn" type="button" onclick={() => take([proposal])} disabled={!!busy}><Icon name="check" size={16} />{tx.take}</button>
						<button class="btn secondary" type="button" onclick={() => change(proposal)} disabled={!!busy}>{tx.change}</button>
						<button class="btn ghost" type="button" onclick={() => keep(proposal)} disabled={!!busy}>{tx.keep}</button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

{#if changing}
	{@const { proposal, preview } = changing}
	<SplitDialog
		fileName={proposal.fileName}
		{preview}
		parts={[]}
		rows={proposal.parts.map(({ part }) => part)}
		plan={proposal.parts}
		onsplit={(cuts, bin) => takeChanged(proposal, cuts, bin)}
		onclose={() => (changing = null)}
	/>
{/if}

<style>
	section,
	.check {
		margin-bottom: var(--space-5);
	}

	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-lg);
	}

	h3 {
		margin: 0;
		font-size: var(--text-base);
	}

	section p {
		margin: 0 0 var(--space-4);
	}

	.msg {
		margin-bottom: var(--space-5);
	}

	.msg .btn {
		margin-left: auto;
	}

	.proposals,
	.parts {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.proposals > li {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.proposals p {
		margin: 0;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
	}

	.unsure {
		color: var(--warn);
	}

	/* The scans are white paper in the dark look too. */
	.sheet img {
		display: block;
		max-width: 100%;
		max-height: 24rem;
		border-radius: var(--radius-s);
		background: white;
	}

	.parts {
		gap: 0;
	}

	.parts li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		min-height: 2.75rem;
		border-top: 1px solid var(--hairline);
	}

	.parts strong {
		min-width: 11rem;
	}

	.parts label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 2.75rem;
	}

	.out {
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
