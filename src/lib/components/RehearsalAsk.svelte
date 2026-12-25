<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { PASSAGE_LENGTH } from '#lib/rehearsals/asks.ts';
	import Icon from './Icon.svelte';

	/** "Bitte proben" for one piece (#615): the passage if they like, or taking the ask back. */
	interface Props {
		piece: { id: string; title: string };
		/** `passage` is null as long as they haven't asked. */
		ask: { concert: string; passage: string | null };
		onclose: () => void;
	}
	let { piece, ask, onclose }: Props = $props();
	const texts = t.rehearsalAsks;

	let dialog = $state<HTMLDialogElement>();
	$effect(() => dialog?.showModal());
	const saving = new FormState();
	let error = $state('');
	const submit = saving.submit({
		onSuccess: () => dialog?.close(),
		onFailure: (answer) => (error = String(answer?.askError ?? texts.failed))
	});
</script>

<dialog bind:this={dialog} {onclose} onclick={(event) => event.target === dialog && dialog?.close()} aria-labelledby="ask-title">
	<form method="POST" action="?/ask" use:enhance={submit}>
		<input type="hidden" name="konzert" value={ask.concert} />
		<input type="hidden" name="stueck" value={piece.id} />
		<header>
			<h2 id="ask-title">{texts.title(piece.title)}</h2>
			<button type="button" class="close" onclick={() => dialog?.close()} aria-label={texts.close}><Icon name="x" size={18} /></button>
		</header>
		<label class="field">
			<span>{texts.passage} <span class="muted">({texts.optional})</span></span>
			<input name="stelle" value={ask.passage ?? ''} maxlength={PASSAGE_LENGTH} placeholder={texts.passageHint} autocomplete="off" />
		</label>
		<p class="muted">{texts.lead}</p>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<div class="actions">
			<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{ask.passage === null ? texts.send : texts.change}</button>
			{#if ask.passage !== null}<button class="btn ghost" name="zurueck" value="1" disabled={saving.busy}>{texts.takeBack}</button>{/if}
		</div>
	</form>
</dialog>

<style>
	dialog {
		width: min(460px, calc(100vw - 2 * var(--space-4)));
		padding: 0;
		border: 0;
		border-radius: var(--radius-l);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-raised);
	}

	dialog::backdrop {
		background: var(--scrim);
	}

	form {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
	}

	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		font-size: var(--text-xl);
		overflow-wrap: anywhere;
	}

	.close {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}

	.field {
		display: grid;
		gap: var(--space-1);
		font-weight: 600;
	}

	.muted {
		color: var(--text-muted);
		font-size: var(--text-sm);
		font-weight: 400;
	}

	.error {
		color: var(--warn);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
