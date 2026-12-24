<script lang="ts">
	import { enhance } from '$app/forms';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import type { FormResult, ProgramGroup } from './types.ts';

	/** "01 | Aktuelles Programm" (#60): how far an orchestra's folder matches, and one button to make it match. */
	let {
		group,
		drive,
		heading,
		result: form,
		syncing = $bindable()
	}: {
		group: ProgramGroup;
		drive: NonNullable<ProgramGroup['drive']>;
		heading: string;
		result: FormResult;
		/** The orchestra whose folder is being synced: one at a time. */
		syncing: string | null;
	} = $props();

	const mine = $derived(form?.currentProgramOrchestra === group.orchestra);
	const result = $derived(mine ? form?.currentProgram : undefined);
</script>

<form
	class="ui-card drive"
	method="POST"
	action="?/currentProgram"
	use:enhance={() => {
		syncing = group.orchestra;
		return async ({ update }) => {
			await update({ reset: false });
			syncing = null;
		};
	}}
>
	<input type="hidden" name="orchestra" value={group.orchestra} />
	<span class="icon" class:done={result || (drive.program && drive.linked === drive.total && !drive.extra.length)}><Icon name="folder" size={18} /></span>
	<span class="body">
		<strong>{heading}</strong>
		<span>
			{#if result}
				{t.currentProgram.done(result.added.length, result.removed.length)}{#if result.removed.length}{' '}{t.currentProgram.removedHint}{/if}{#if result.stuck.length}{' '}{t.currentProgram.stuck(result.stuck)}{/if}
			{:else if !drive.program}
				{t.currentProgram.noFolder(drive.orchestra)}
			{:else if drive.linked === drive.total && !drive.extra.length}
				{t.currentProgram.complete(drive.total, drive.program)}
			{:else}
				{t.currentProgram.partly(drive.linked, drive.total, drive.program)}{#if drive.extra.length}{' '}{t.currentProgram.extra(drive.extra.length)}{/if}
			{/if}
			{#if !drive.next}· {t.currentProgram.notNext}{/if}
		</span>
		{#if mine && form?.currentProgramError}<span class="drive-error" role="alert">{form.currentProgramError}</span>{/if}
	</span>
	{#if result}<a class="open" href={result.folderUrl} target="_blank" rel="noopener noreferrer">{t.currentProgram.open}<Icon name="external" size={14} /></a>{/if}
	<button class="btn small secondary" disabled={syncing !== null}><Icon name="refresh" size={16} />{t.currentProgram.sync}</button>
</form>

<style>
	.icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-control);
		background: var(--surface-2);
		color: var(--text-muted);
	}

	/* On a phone the status reads across the card and the button drops below it. */
	.body {
		display: grid;
		flex: 1 1 14rem;
		min-width: 0;
		line-height: 1.35;
	}

	.body strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.body span {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.drive {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
	}

	.icon.done {
		background: color-mix(in oklab, var(--ok) 14%, transparent);
		color: var(--ok);
	}

	.open {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.body .drive-error {
		color: var(--danger);
	}
</style>
