<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';
	import ProgramList from '../ProgramList.svelte';
	import DriveCard from './DriveCard.svelte';
	import Section from './Section.svelte';
	import type { FormResult, Program } from './types.ts';

	/** What's played: one list, or one per orchestra. */
	let {
		id,
		program,
		inlineTools,
		result: form
	}: {
		/** The date's id, ready for a link. */
		id: string;
		program: Program;
		/** Editing links, Drive and suggestions belong here only where there's no "Planung" to keep them in. */
		inlineTools: boolean;
		result: FormResult;
	} = $props();

	const several = $derived(program.groups.length > 1);
	let syncing = $state<string | null>(null);
</script>

<Section title={t.concert.program}>
	{#snippet actions()}
		{#if program.items.length}
			<a href="/kalender/{id}/drucken"><Icon name="print" size={16} />{t.print.link}</a>
			{#if program.canPrintSet}<a href="/kalender/{id}/stimmensatz"><Icon name="file" size={16} />{t.partSet.link}</a>{/if}
		{/if}
		{#if program.canEdit && !several && inlineTools}
			<a href={program.groups[0].editUrl}><Icon name="edit" size={16} />{t.editor.edit}</a>
		{/if}
	{/snippet}
	{#if program.saved}<p class="ui-saved" role="status"><Icon name="check" size={16} />{t.editor.saved}</p>{/if}
	{#if program.driveAuto === 'ok'}<p class="ui-saved" role="status"><Icon name="folder" size={16} />{t.currentProgram.autoDone}</p>{/if}
	{#if program.driveAuto === 'fehler'}<p class="ui-saved warn" role="status"><Icon name="alert" size={16} />{t.currentProgram.autoFailed}</p>{/if}
	{#if program.sharedFrom}
		<p class="note">
			<Icon name="link" size={16} />
			<span>{t.concert.sharedFrom} <a href="/kalender/{encodeURIComponent(program.sharedFrom.id)}">{program.sharedFrom.title}</a></span>
		</p>
	{:else if program.sharedWith.length}
		<p class="note">
			<Icon name="link" size={16} />
			<span>
				{t.concert.sharedWith}
				{#each program.sharedWith as other, i (other.id)}{i ? ', ' : ' '}<a href="/kalender/{encodeURIComponent(other.id)}">{other.title}</a>{/each}
			</span>
		</p>
	{/if}
	{#if program.canEdit && program.suggestions && inlineTools}
		<p class="note">
			<Icon name="bulb" size={16} />
			<a href="/kalender/{id}/programm">{t.editor.openSuggestions(program.suggestions)}</a>
		</p>
	{/if}
	{#each program.groups as group (group.orchestra)}
		<!-- Several orchestras: each programme under its own heading, edited on its own. -->
		{#if several}
			<div class="group-head" class:joint={group.joint}>
				<h3>{#if group.joint}<Icon name="link" size={16} />{/if}{group.label}</h3>
				{#if program.canEdit && inlineTools}
					<a href={group.editUrl}><Icon name="edit" size={16} />{t.editor.edit}</a>
				{/if}
			</div>
		{/if}
		{#if group.items.length}
			<ProgramList items={group.items} total />
			{#if group.drive && inlineTools}
				<div class="drive"><DriveCard {group} drive={group.drive} heading={t.currentProgram.title} result={form} bind:syncing /></div>
			{/if}
		{:else}
			<p class="ui-placeholder">{program.sheet === 'ok' ? t.concert.programEmpty : t.concert.programNoSheet}</p>
		{/if}
	{/each}
	{#if program.canEdit && program.jointUrl && inlineTools}
		<!-- Nothing played together yet: one click to the editor's tab for it. -->
		<a class="add-joint" href={program.jointUrl}><Icon name="link" size={16} />{t.editor.addJoint(program.jointNames)}</a>
	{/if}
	<!-- Where it's kept only matters to those who keep it. -->
	{#if program.canEdit && program.items.length && inlineTools}<p class="hint">{t.concert.programHint}</p>{/if}
</Section>

<style>
	.drive {
		margin-top: var(--space-3);
	}

	.hint {
		margin: var(--space-2) var(--space-1) 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.group-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 var(--space-3);
		margin: var(--space-5) 0 var(--space-2);
	}

	.group-head:first-of-type {
		margin-top: var(--space-2);
	}

	.group-head h3 {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-base);
	}

	/* Played together: set apart in the accent colour, so it reads as its own part of the evening. */
	.group-head.joint h3 {
		color: var(--accent);
	}

	.add-joint {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-4);
		padding: var(--space-2) var(--space-3);
		border: 1px dashed var(--border);
		border-radius: var(--radius-m);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.add-joint:hover {
		border-color: var(--accent);
	}

	.group-head a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--accent);
		font-size: var(--text-sm);
		font-weight: 600;
	}

	.note {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-3) var(--space-1);
		color: var(--text-muted);
		font-size: var(--text-md);
	}

	.note :global(svg) {
		flex: none;
		color: var(--accent);
	}

	.note a {
		color: var(--accent);
		font-weight: 600;
	}
</style>
