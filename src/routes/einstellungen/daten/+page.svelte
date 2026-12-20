<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
	const saving = new FormState();

	const complete = $derived(data.tabs.every((tab) => tab.present || tab.off));

	/** Asks first before replacing everything. */
	const ask = (question: string) => (event: SubmitEvent) => confirm(question) || event.preventDefault();
</script>

<Title title={t.setup.title} />
<PageHeader title={t.setup.title} lead={t.setup.lead} />

<div class="card">
	<p class="label">{t.setup.tabs}</p>
	<ul class="tabs">
		{#each data.tabs as tab (tab.name)}
			<li class:present={tab.present}>
				<Icon name={tab.present ? 'check' : 'minus'} size={16} />
				{tab.name}
				<span class="ui-muted small">{tab.present ? t.setup.present : tab.off ? t.setup.off : t.setup.absent}</span>
			</li>
		{/each}
	</ul>
	{#if data.counts}<p class="ui-muted">{t.setup.counts(data.counts.pieces, data.counts.concerts, data.counts.program)}</p>{/if}
	{#if complete}<p>{t.setup.ready}</p>{/if}
	<p class="ui-muted small">{t.dataMove.backup}</p>
</div>

{#if form?.createdTabs}
	<div class="card ok" role="status">
		<p><strong>{t.setup.done}</strong></p>
		{#if form.createdTabs.length}<p>{t.setup.created(form.createdTabs.join(', '))}</p>{/if}
		{#if form.migrations?.length}<p>{t.setup.database(form.migrations.join(', '))}</p>{/if}
	</div>
{:else if form && 'done' in form}
	<div class="card ok" role="status"><p>{form.done}</p></div>
{:else if form?.problem}
	<div class="card error" role="alert"><p>{form.problem}</p></div>
{/if}

<div class="actions">
	<form method="POST" action="?/setup" use:enhance={saving.submit()}>
		<button class="btn" disabled={saving.busy}>
			<Icon name={complete ? 'refresh' : 'sparkle'} size={16} />
			{complete ? t.setup.rerun : t.setup.run}
		</button>
	</form>
	<a class="link" href="/api/daten" download>{t.dataMove.download}</a>
</div>
<p class="ui-muted small">{t.setup.safe}</p>

{#if data.problems.length}
	<section class="problems">
		<h2>{t.setup.problems}</h2>
		<ul>
			{#each data.problems as problem, i (i)}
				<li>
					<span class="kind">{t.setup.problem[problem.kind]}</span>
					<span>{t.common.quote(problem.value)}</span>
					<span class="ui-muted">{problem.tab}{problem.row ? `, ${t.setup.row(problem.row)}` : ''}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if data.hasD1}
	<!-- The way back from a backup file (#186): replaces everything in D1. -->
	<section class="card restore">
		<h2>{t.dataMove.restoreTitle}</h2>
		<p class="ui-muted">{t.dataMove.restoreLead}</p>
		<form method="POST" action="?/restore" enctype="multipart/form-data" onsubmit={ask(t.dataMove.restoreConfirm)} use:enhance={saving.submit()}>
			<label class="file">
				<span>{t.dataMove.restoreFile}</span>
				<input type="file" name="backup" accept="application/json,.json" required />
			</label>
			<button class="btn secondary" disabled={saving.busy}>
				<Icon name="history" size={16} />
				{t.dataMove.restoreButton}
			</button>
		</form>
	</section>
{:else}
	<p class="ui-muted small">{t.dataMove.noD1}</p>
{/if}

<style>
	.card {
		--state: var(--border);
		display: grid;
		gap: var(--space-2);
		margin-bottom: var(--space-4);
		padding: var(--space-4);
		border: 1px solid color-mix(in oklab, var(--state) 45%, var(--border));
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--state) 6%, var(--surface));
	}

	.restore {
		margin-top: var(--space-5);
	}

	.restore form {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--space-3);
	}

	.file {
		display: grid;
		gap: var(--space-1);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.card.ok {
		--state: var(--ok);
	}

	.card.error {
		--state: var(--danger);
	}

	.card p,
	.card h2 {
		margin: 0;
	}

	h2 {
		font-size: var(--text-lg);
	}

	.label {
		color: var(--text-muted);
		font-size: var(--text-2xs);
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.tabs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tabs li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: 4px 12px;
		border: 1px dashed var(--border);
		border-radius: var(--radius-pill);
		font-weight: 500;
	}

	.tabs li.present {
		border-style: solid;
		color: var(--ok);
	}

	.problems {
		margin-top: var(--space-5);
	}

	.problems h2 {
		margin: 0 0 var(--space-2) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.problems ul {
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		background: var(--surface);
	}

	.problems li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
	}

	.problems li + li {
		border-top: 1px solid var(--border);
	}

	.kind {
		color: var(--warn);
		font-weight: 600;
	}

	.small {
		font-size: var(--text-sm);
	}

	.link {
		color: var(--accent);
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
