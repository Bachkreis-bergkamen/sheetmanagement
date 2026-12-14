<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '#lib/components/Icon.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
</script>

<Title title={t.mcp.consent.title} />

<!-- A plain form, no enhance: the answer is a redirect to the app, often another site or a desktop app. -->
<section class="card">
	<span class="logo"><Icon name="link" size={28} /></span>
	<h1>{t.mcp.consent.title}</h1>

	{#if data.problem}
		<p class="error" role="alert"><Icon name="alert" size={18} />{data.problem}</p>
	{:else}
		<p class="lead">{t.mcp.consent.lead(data.app ?? '')}</p>

		<div class="address">
			<span>{t.mcp.consent.address}</span>
			<strong>{data.host}</strong>
			<small>{t.mcp.consent.addressHint}</small>
		</div>

		<form method="POST">
			<fieldset>
				<legend>{t.mcp.consent.canTitle}</legend>
				<p class="scope"><Icon name="eye" size={18} />{t.mcp.consent.read}</p>
				{#if data.asksWrite}
					<label class="scope">
						<input type="checkbox" name="write" checked />
						<span>{t.mcp.consent.write}<small>{t.mcp.consent.writeHint}</small></span>
					</label>
				{/if}
			</fieldset>
			<p class="small">{t.mcp.consent.never}</p>
			{#if form?.failed}<p class="error" role="alert">{t.mcp.consent.failed}</p>{/if}
			<div class="actions">
				<button class="button" name="decision" value="allow">{t.mcp.consent.allow}</button>
				<button class="link" name="decision" value="deny">{t.mcp.consent.deny}</button>
			</div>
		</form>
	{/if}

	<p class="small">{t.mcp.consent.as(data.who)}</p>
</section>

<style>
	.card {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		max-width: 480px;
		margin: var(--space-6) auto;
		padding: var(--space-6) var(--space-5);
		border: 1px solid var(--border);
		border-radius: var(--radius-l);
		background: var(--surface);
		text-align: center;
	}

	.logo {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: var(--radius-m);
		background: var(--accent-soft);
		color: var(--accent);
	}

	.lead {
		font-size: var(--text-lg);
	}

	.address {
		display: grid;
		gap: var(--space-1);
		width: 100%;
		padding: var(--space-3);
		border-radius: var(--radius-m);
		background: var(--bg);
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.address strong {
		color: var(--text);
		font-size: var(--text-base);
		overflow-wrap: anywhere;
	}

	form {
		display: grid;
		gap: var(--space-3);
		width: 100%;
	}

	fieldset {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		border: 0;
		text-align: left;
	}

	legend {
		margin-bottom: var(--space-2);
		font-weight: 600;
	}

	.scope {
		display: flex;
		gap: var(--space-2);
		align-items: flex-start;
		color: var(--text);
	}

	.scope input {
		margin-top: 3px;
		accent-color: var(--accent);
	}

	.scope span {
		display: grid;
	}

	.scope small,
	.small {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		justify-content: center;
		align-items: center;
	}

	.button {
		padding: 10px 22px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--accent-contrast);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.link {
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 500;
		cursor: pointer;
	}

	.error {
		display: flex;
		gap: var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--danger) 10%, transparent);
		color: var(--text);
		text-align: left;
	}
</style>
