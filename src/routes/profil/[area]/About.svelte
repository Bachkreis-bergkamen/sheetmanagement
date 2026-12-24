<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import MemberFields from '#lib/components/MemberFields.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageProps } from './$types';

	/** What the member plays and whether they take part: their own row in "Mitglieder". */
	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const saving = new FormState();
</script>

{#if data.member}
	<form class="ui-card card" method="POST" action="?/save" use:enhance={saving.submit()} data-tour="profile">
		<!-- Rebuilt after saving, so the form shows what's in the sheet now. -->
		{#key JSON.stringify(data.member)}
			<MemberFields member={data.member} instruments={data.instruments} common={data.common} orchestras={data.orchestras} nameOnly={data.member.status === 'eltern'} />
		{/key}

		{#if data.member.groups.length}
			<p class="roles">
				<span class="muted">{t.profile.groups}</span>
				{#each data.member.groups as group (group)}<span class="tag">{group}</span>{/each}
				<span class="muted small">{t.profile.groupsHint}</span>
			</p>
		{/if}

		{#if form?.message}<p class="msg error" role="alert">{form.message}</p>{/if}
		<div class="actions">
			<button class="btn" disabled={saving.busy}><Icon name="check" size={16} />{t.profile.save}</button>
			{#if form?.saved}<span class="saved" role="status"><Icon name="check" size={16} />{t.profile.saved}</span>{/if}
		</div>
	</form>
{/if}
