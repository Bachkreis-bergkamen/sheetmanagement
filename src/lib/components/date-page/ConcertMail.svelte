<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { askFirst, FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { EventData } from './types.ts';

	/** The mail about this concert to everyone who asked for one on the website: read it, then release it once. */
	let { mail }: { mail: NonNullable<EventData['audience']> } = $props();
	const a = t.audience;
	const sending = new FormState();
	const problem = $derived((page.form as { audienceError?: string } | null)?.audienceError);
</script>

<div class="mail" id="website-mail">
	<h3><Icon name="mail" size={16} />{a.title}</h3>
	{#if problem}<p class="msg error" role="alert">{problem}</p>{/if}
	{#if mail.released}
		<p role="status"><Icon name="check" size={16} />{a.released(mail.released.on, mail.released.to)}{mail.released.waiting ? ` ${a.waiting(mail.released.waiting)}` : ''}</p>
	{:else}
		<p class="ui-hint">
			{mail.subscribers ? a.subscribers(mail.subscribers) : a.nobody}
			{#if mail.state === 'closed'}{a.closed}{:else if mail.state === 'no-mail'}{a.noMail}{:else if mail.state === 'early'}{a.tooEarly(mail.from)}{:else if mail.state === 'ready'}{a.hint}{/if}
		</p>
	{/if}
	{#if mail.subscribers}
		<details class="ui-disclosure" open={page.url.searchParams.get('website') === 'mail'}>
			<summary>{a.preview}</summary>
			<strong>{mail.preview.de.subject}</strong>
			<p class="text" lang="de">{mail.preview.de.text}</p>
			<details class="ui-disclosure">
				<summary>{a.english}</summary>
				<strong>{mail.preview.en.subject}</strong>
				<p class="text" lang="en">{mail.preview.en.text}</p>
			</details>
		</details>
	{/if}
	{#if mail.state === 'ready'}
		<form method="POST" action="?/audienceMail" use:enhance={sending.submit()} onsubmit={askFirst(a.confirmSend(mail.subscribers))}>
			<button class="btn small" disabled={sending.busy}><Icon name="mail" size={16} />{a.send(mail.subscribers)}</button>
		</form>
	{/if}
</div>

<style>
	.mail {
		display: grid;
		gap: var(--space-2);
		margin: 0 0 var(--space-3);
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-m);
		font-size: var(--text-sm);
	}

	h3,
	p {
		margin: 0;
	}

	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: inherit;
	}

	[role='status'] :global(svg) {
		margin-right: var(--space-1);
		color: var(--ok);
		vertical-align: -3px;
	}

	.text {
		margin: var(--space-2) 0;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
</style>
