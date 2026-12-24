<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { DeletePreview } from '#lib/server/archive-delete.ts';
	import Icon from './Icon.svelte';

	/**
	 * Deleting an archive concert in two steps: the first opens what goes and what stays, the
	 * second deletes. A <details>, so it works the same before the page's script has loaded.
	 */
	let { preview, version, error }: { preview: DeletePreview; version: string; error?: string } = $props();

	const text = t.archive.remove;
	const saving = new FormState();
	const goes = $derived(
		[
			text.entry,
			preview.program && !preview.sharedWith.length && text.program(preview.program),
			preview.notes && text.notes(preview.notes),
			preview.assignments && text.assignments(preview.assignments),
			preview.past && text.chronicle,
			preview.published && text.website
		].filter((line) => typeof line === 'string')
	);
	const stays = $derived(
		[
			text.pieces,
			preview.sharedWith.length && text.shared(preview.sharedWith.join(', ')),
			// Also when they couldn't be counted: they are kept all the same.
			preview.album !== 0 && text.album
		].filter((line) => typeof line === 'string')
	);
</script>

<details class="ui-disclosure remove" open={!!error}>
	<summary><Icon name="trash" size={16} />{text.title}</summary>
	<form method="POST" action="?/deleteArchive" use:enhance={saving.submit()}>
		<input type="hidden" name="version" value={version} />
		{#if error}<p class="msg error" role="alert">{error}</p>{/if}
		<div>
			<p>{text.goes}</p>
			<ul>{#each goes as line (line)}<li>{line}</li>{/each}</ul>
		</div>
		<div>
			<p>{text.stays}</p>
			<ul>{#each stays as line (line)}<li>{line}</li>{/each}</ul>
		</div>
		<p><strong>{text.warning}</strong></p>
		<button class="btn ghost danger" disabled={saving.busy}><Icon name="trash" size={16} />{text.confirm}</button>
	</form>
</details>

<style>
	.remove {
		border-top: 1px solid var(--border);
		padding-top: var(--space-2);
	}

	summary,
	.danger {
		color: var(--danger);
	}

	form {
		display: grid;
		gap: var(--space-3);
		padding-top: var(--space-2);
		font-size: var(--text-md);
	}

	ul {
		margin: var(--space-1) 0 0;
		padding-left: var(--space-5);
	}

	.danger {
		justify-self: start;
	}
</style>
