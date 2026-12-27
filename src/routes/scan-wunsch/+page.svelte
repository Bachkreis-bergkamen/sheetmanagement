<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { FormState, showError } from '#lib/forms.svelte.ts';
	import { offerUrl } from '#lib/offers/offers.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { searchText } from '#lib/music/text.ts';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentSelect from '#lib/components/InstrumentSelect.svelte';
	import PartUpload from '#lib/components/PartUpload.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';

	/**
	 * Asking for a scan: of a part, once a piece from the archive is chosen (?stueck=…), else of a
	 * whole piece the archive doesn't have. While typing its title, similar pieces it does have
	 * are offered, so nobody asks for one that's there. Whoever has the part uploads it instead of
	 * asking for it; before a piece is chosen, the gaps in the member's own part say where that helps.
	 */

	let { data, form } = $props();
	const saving = new FormState();

	let title = $state(untrack(() => (data.state === 'ready' ? data.title : '')));
	// Which part it is, for both ways: asking for it and uploading it.
	let instrument = $derived(data.state === 'ready' ? data.instrument : '');
	let number = $derived(data.state === 'ready' && data.number ? String(data.number) : '');
	let voiceKey = $derived(data.state === 'ready' ? data.voiceKey : '');
	/** A voice of a flexible arrangement is chosen: it has a number and a key. */
	const voice = $derived(data.state === 'ready' && data.flex?.instrument === instrument ? data.flex : null);
	let comment = $state('');
	/** Pages are chosen: then it's an upload, and asking for a scan steps aside. */
	let uploading = $state(false);
	let arrived = $state('');

	async function withdraw(offer: { id: string; part: string }) {
		if (!confirm(t.offers.withdrawAsk(offer.part))) return;
		const answer = await fetch(offerUrl(offer.id), { method: 'DELETE' }).catch(() => null);
		// Gone already (someone decided meanwhile): the list says what became of it.
		if (!answer?.ok && answer?.status !== 404) showError(t.offers.problems.failed);
		arrived = '';
		await invalidateAll();
	}
	const MAX_MATCHES = 6;
	const matches = $derived.by(() => {
		const words = searchText(title).split(/\s+/).filter(Boolean);
		if (data.state !== 'ready' || title.trim().length < 2) return [];
		return data.archive.filter((piece) => words.every((word) => searchText(piece.title, piece.composer).includes(word))).slice(0, MAX_MATCHES);
	});
</script>

<Title title={t.scanWish.title} />
<PageHeader title={t.scanWish.title} lead={t.scanWish.lead} />

{#if data.state === 'sign-in'}
	<p class="msg info">{t.scanWish.signInNeeded}</p>
{:else if data.state === 'not-set-up'}
	<p class="msg info">{t.reports.notSetUp}</p>
{:else}
	{#if arrived}
		<p class="msg ok" role="status"><Icon name="check" size={16} />{t.offers.thanks(arrived)}</p>
	{:else if form?.message}
		<p class="msg error" role="alert">{form.message}</p>
	{:else if form?.wished}
		<p class="msg ok" role="status"><Icon name="check" size={16} />{form.wished === 'new' ? t.scanWish.thanks : t.scanWish.already}</p>
	{/if}

	{#if data.gaps.length}
		<section class="yours" aria-labelledby="yours-title">
			<h2 class="ui-label" id="yours-title">{t.offers.yours}</h2>
			<p class="ui-hint">{t.offers.yoursLead}</p>
			<ul class="matches">
				{#each data.gaps as gap (gap.href)}
					<li>
						<a href={gap.href} aria-label={t.offers.missingIn(gap.part, gap.title)}>
							<Icon name="up" size={16} />
							<span>{gap.title}<span class="ui-hint">{` · ${gap.part}`}</span></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- A new form per piece, so its fields start from that piece. -->
	{#key data.piece?.id}
		<form class="wish ui-card" method="POST" use:enhance={saving.submit({ reset: true, onSuccess: () => ((title = ''), (comment = ''), (arrived = '')) })}>
			{#if data.piece}
				<input type="hidden" name="pieceId" value={data.piece.id} />
				<div class="chosen wide">
					<div>
						<a class="piece" href="/stuecke/{encodeURIComponent(data.piece.id)}">{data.piece.title}</a>
						{#if data.piece.composer}<span class="ui-hint">{data.piece.composer}</span>{/if}
					</div>
					<a class="btn small ghost" href="/scan-wunsch">{t.scanWish.otherPiece}</a>
				</div>
				{#if data.piece.hasMusic}
					<label class="field">
						{t.scanWish.part}
						<InstrumentSelect name="instrument" required bind:value={instrument} common={data.common} groups={[{ names: data.instruments }]} />
					</label>
					<label class="field">
						{t.scanWish.number}
						<select name="number" bind:value={number} required={!!voice}>
							<option value="">–</option>
							{#each voice ? voice.numbers.map(String) : ['I', 'II', 'III', 'IV'] as label, i (label)}<option value={String(i + 1)}>{label}</option>{/each}
						</select>
					</label>
					{#if voice}
						<label class="field">
							{t.piece.flex.key}
							<select name="voiceKey" bind:value={voiceKey} required>
								<option value="">–</option>
								{#each voice.keys as key (key)}<option value={key}>{key}</option>{/each}
							</select>
						</label>
					{/if}
					{#if data.piece.present.length}<p class="ui-hint wide">{t.scanWish.present(data.piece.present.join(', '))}</p>{/if}
				{:else}
					<p class="ui-hint wide">{t.scanWish.wholePiece}</p>
				{/if}
			{:else}
				<label class="field">
					{t.scanWish.pieceTitle}
					<input name="title" required maxlength="150" autocomplete="off" placeholder={t.scanWish.pieceHint} bind:value={title} />
				</label>
				<label class="field">{t.scanWish.composer}<input name="composer" maxlength="100" autocomplete="off" /></label>
				<div class="wide" aria-live="polite">
					{#if matches.length}
						<p class="ui-hint">{t.scanWish.inArchive}</p>
						<ul class="matches">
							{#each matches as piece (piece.id)}
								<li>
									<a href="/scan-wunsch?stueck={encodeURIComponent(piece.id)}">
										<Icon name="music" size={16} />
										<span>{piece.title}{#if piece.composer}<span class="ui-hint">{` · ${piece.composer}`}</span>{/if}</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else if title.trim().length > 1}
						<p class="ui-hint">{t.scanWish.notInArchive}</p>
					{/if}
				</div>
			{/if}
			<label class="field wide">
				{t.scanWish.comment}
				<input name="comment" maxlength="1000" bind:value={comment} placeholder={t.scanWish.commentHint} autocomplete="off" />
			</label>
			{#if data.piece?.takesUpload}
				<div class="wide have">
					<PartUpload
						pieceId={data.piece.id}
						{instrument}
						{number}
						voiceKey={voice ? voiceKey : ''}
						{comment}
						bind:active={uploading}
						ondone={(part) => {
							arrived = part;
							comment = '';
							scrollTo({ top: 0 });
							return invalidateAll();
						}}
					/>
				</div>
			{/if}
			{#if !uploading}
				<div class="wide ask">
					{#if data.piece?.takesUpload}<span class="ui-hint">{t.offers.or}</span>{/if}
					<button class="btn" class:secondary={data.piece?.takesUpload} disabled={saving.busy}><Icon name="plus" size={16} />{t.scanWish.send}</button>
				</div>
			{/if}
		</form>
	{/key}

	{#if data.offers.length}
		<section class="sent" aria-labelledby="offers-title">
			<h2 class="ui-label" id="offers-title">{t.offers.mine}</h2>
			<ul class="mine ui-list">
				{#each data.offers as offer (offer.id)}
					<li>
						<div>
							<a class="piece" href="/stuecke/{encodeURIComponent(offer.pieceId)}">{offer.piece}</a>
							<span class="ui-hint">{offer.part} · {offer.date}</span>
							{#if offer.note}<p class="note">{offer.note}</p>{/if}
							{#if offer.status === 'waiting'}
								<p class="note own">
									<a href={offerUrl(offer.id)} target="_blank" rel="noopener">{t.offers.look}</a>
									<button type="button" onclick={() => withdraw(offer)}>{t.offers.withdraw}</button>
								</p>
							{/if}
						</div>
						<span class="status" class:done={offer.status === 'accepted'}>{t.offers.status[offer.status]}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if data.mine.length}
		<section aria-labelledby="mine-title">
			<h2 class="ui-label" id="mine-title">{t.scanWish.mine}</h2>
			<ul class="mine ui-list">
				{#each data.mine as wish (wish.id)}
					<li>
						<div>
							{#if wish.pieceId}<a class="piece" href="/stuecke/{encodeURIComponent(wish.pieceId)}">{wish.piece}</a>{:else}<strong>{wish.piece}</strong>{/if}
							<span class="ui-hint">{wish.part} · {wish.date}</span>
							{#if wish.note}<p class="note">{wish.note}</p>{/if}
						</div>
						<span class="status {wish.status}">{t.scanWish.status[wish.status]}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<style>
	.msg {
		margin-bottom: var(--space-4);
	}

	.wish {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}

	.wide {
		grid-column: 1 / -1;
		margin: 0;
	}

	.chosen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.piece {
		color: var(--accent);
		font-weight: 600;
	}

	.matches {
		display: grid;
		gap: var(--space-1);
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
	}

	.matches a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 44px;
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text);
		font-weight: 600;
	}

	.matches a:hover {
		background: var(--accent-soft);
	}

	.matches :global(.ui-hint) {
		font-weight: 400;
	}

	.yours,
	.sent {
		margin-bottom: var(--space-6);
	}

	.yours > p {
		margin: var(--space-1) 0 0;
	}

	.have {
		padding-top: var(--space-3);
		border-top: 1px solid var(--hairline);
	}

	.ask {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.own {
		display: flex;
		gap: var(--space-4);
	}

	.own a,
	.own button {
		padding: var(--space-1) 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.mine {
		margin-top: var(--space-2);
	}

	.mine li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
	}

	.mine li > div {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.note {
		margin: var(--space-1) 0 0;
		font-size: var(--text-sm);
	}

	.status {
		flex: none;
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--surface-2);
		font-size: var(--text-2xs);
		font-weight: 600;
	}

	.status.done {
		background: color-mix(in oklab, var(--ok) 14%, transparent);
		color: var(--ok);
	}
</style>
