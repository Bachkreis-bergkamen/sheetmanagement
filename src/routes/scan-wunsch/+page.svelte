<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { searchText } from '#lib/music/text.ts';
	import Icon from '#lib/components/Icon.svelte';
	import InstrumentSelect from '#lib/components/InstrumentSelect.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';

	/**
	 * Asking for a scan: of a part, once a piece from the archive is chosen (?stueck=…), else of a
	 * whole piece the archive doesn't have. While typing its title, similar pieces it does have
	 * are offered, so nobody asks for one that's there.
	 */

	let { data, form } = $props();
	const saving = new FormState();

	let title = $state(untrack(() => (data.state === 'ready' ? data.title : '')));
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
	{#if form?.message}
		<p class="msg error" role="alert">{form.message}</p>
	{:else if form?.wished}
		<p class="msg ok" role="status"><Icon name="check" size={16} />{form.wished === 'new' ? t.scanWish.thanks : t.scanWish.already}</p>
	{/if}

	<!-- A new form per piece, so its fields start from that piece. -->
	{#key data.piece?.id}
		<form class="wish ui-card" method="POST" use:enhance={saving.submit({ reset: true, onSuccess: () => (title = '') })}>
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
						<InstrumentSelect name="instrument" required value={data.instrument} common={data.common} groups={[{ names: data.instruments }]} />
					</label>
					<label class="field">
						{t.scanWish.number}
						<select name="number" value={data.number ? String(data.number) : ''}>
							<option value="">–</option>
							{#each ['I', 'II', 'III', 'IV'] as roman, i (roman)}<option value={String(i + 1)}>{roman}</option>{/each}
						</select>
					</label>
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
				<input name="comment" maxlength="1000" placeholder={t.scanWish.commentHint} autocomplete="off" />
			</label>
			<div class="wide">
				<button class="btn" disabled={saving.busy}><Icon name="plus" size={16} />{t.scanWish.send}</button>
			</div>
		</form>
	{/key}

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
