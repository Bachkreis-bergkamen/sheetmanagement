<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { PageProps } from './$types';

	/** Photos and videos (#299): their own answer, or a note that their parents give it. */
	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const photoSave = new FormState();
</script>

{#if data.photos}
	<section class="ui-card feed" id="fotos">
		<p>{t.photos.state[data.photos.answer]}</p>
		{#if data.photos.byParents}
			<p class="muted">{t.photos.byParents}</p>
		{:else}
			<form class="choices" method="POST" action="?/photos" use:enhance={photoSave.submit()}>
				<button class="btn secondary" name="allowed" value="yes" disabled={photoSave.busy || data.photos.answer === 'yes'}>{t.photos.allow}</button>
				<button class="btn ghost" name="allowed" value="no" disabled={photoSave.busy || data.photos.answer === 'no'}>{t.photos.refuse}</button>
			</form>
		{/if}
		{#if form && 'photoSaved' in form}<p class="saved" role="status"><Icon name="check" size={16} />{t.photos.saved}</p>{/if}
		{#if form && 'photoMessage' in form && form.photoMessage}<p class="msg error" role="alert">{form.photoMessage}</p>{/if}
	</section>
{/if}
