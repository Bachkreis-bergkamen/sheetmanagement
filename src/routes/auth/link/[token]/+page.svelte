<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import AuthCard from '#lib/components/AuthCard.svelte';
	import Title from '#lib/components/Title.svelte';

	let { data, form } = $props();
</script>

<Title title={t.accessLink.title} />

<AuthCard>
	{#if data.valid && !form?.invalid}
		<h1>{t.accessLink.hello(data.firstName)}</h1>
		<p>{t.accessLink.lead}</p>
		<form method="POST">
			<button class="btn">{t.accessLink.signIn}</button>
		</form>
		<p class="small">{t.accessLink.keep}</p>
	{:else}
		<h1>{t.accessLink.title}</h1>
		<p class="error" role="alert">{t.accessLink.invalid}</p>
		<a class="link" href="/anmelden">{t.accessLink.toSignIn}</a>
	{/if}
</AuthCard>

<style>
	p {
		color: var(--text-muted);
	}

	.small {
		font-size: var(--text-xs);
	}

	.error {
		padding: var(--space-3) var(--space-4);
		border-radius: var(--radius-m);
		background: color-mix(in oklab, var(--danger) 10%, transparent);
		color: var(--text);
	}

	.link {
		color: var(--accent);
		font-weight: 600;
	}
</style>
