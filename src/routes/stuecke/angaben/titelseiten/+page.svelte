<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Crumbs from '#lib/components/Crumbs.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';

	/**
	 * Composer and arranger from the notes: this page draws the title pages for an assistant, as
	 * PDFs are only ever opened in the browser, and shows where the notes say something else.
	 */
	let { data } = $props();
	const tx = t.titlePages;
	const saving = new FormState();
	const PICTURE = '/stuecke/angaben/titelseiten/bild';

	/** What is running, for the status line; empty: nothing. */
	let busy = $state('');
	let stopped = $state(false);
	let failed = $state('');

	async function prepare() {
		const pieces = data.toPrepare;
		const problems: string[] = [];
		stopped = false;
		failed = '';
		busy = tx.preparing(1, pieces.length, pieces[0].title);
		const { drawTitlePicture } = await import('#lib/music/title-picture.ts');
		// One after the other; what fails is named at the end and the rest goes on.
		for (const [i, piece] of pieces.entries()) {
			if (stopped) break;
			busy = tx.preparing(i + 1, pieces.length, piece.title);
			try {
				const response = await fetch(`${PICTURE}?${new URLSearchParams({ stueck: piece.id, stand: piece.version })}`, { method: 'PUT', body: await drawTitlePicture(piece) });
				if (!response.ok) throw new Error(String(response.status));
			} catch (error) {
				console.error(error);
				problems.push(piece.title);
			}
		}
		await invalidateAll();
		busy = '';
		failed = problems.join(', ');
	}
</script>

<Title title={tx.title} />
<Crumbs items={[{ href: '/stuecke/angaben', label: t.details.title }]} />
<PageHeader title={tx.title} lead={tx.lead} />

{#if busy}
	<p class="msg info" role="status">
		{busy}
		<button class="btn ghost small" type="button" onclick={() => (stopped = true)} disabled={stopped}>{tx.stop}</button>
	</p>
{:else if failed}
	<p class="msg error" role="alert">{tx.notPrepared(failed)}</p>
{/if}

{#if !data.enabled}
	<p class="msg info">{tx.notSetUp}</p>
{:else if !data.toPrepare.length && !data.waiting && !data.remarks.length}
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

	{#if data.remarks.length}
		<h2>{tx.remarksTitle}</h2>
		<p class="ui-hint">{tx.remarksLead}</p>
		<ul>
			{#each data.remarks as { id, title, remark } (id)}
				{@const picture = `${PICTURE}?stueck=${encodeURIComponent(id)}`}
				<li class="ui-card">
					<h3>{title}</h3>
					<p>{remark}</p>
					<a href={picture} target="_blank"><img src={picture} alt={tx.picture(title)} loading="lazy" /></a>
					<form method="POST" action="?/done" use:enhance={saving.submit()}>
						<input type="hidden" name="id" value={id} />
						<a class="btn secondary" href="/stuecke/{encodeURIComponent(id)}/bearbeiten"><Icon name="edit" size={16} />{tx.edit}</a>
						<button class="btn ghost" disabled={saving.busy}><Icon name="check" size={16} />{tx.done}</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	section,
	.msg {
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

	.msg .btn {
		margin-left: auto;
	}

	ul {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	li p {
		margin: 0;
	}

	/* The scans are white paper in the dark look too. */
	img {
		display: block;
		max-width: 100%;
		max-height: 24rem;
		border-radius: var(--radius-s);
		background: white;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
