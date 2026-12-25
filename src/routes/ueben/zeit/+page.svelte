<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import PracticeTime from '#lib/components/PracticeTime.svelte';
	import Title from '#lib/components/Title.svelte';
	import * as t from '#lib/i18n/texts.ts';

	let { data, form } = $props();
</script>

<Title title={t.practice.title} />
<!-- Practice time also works while an orchestra has the Übebereich turned off. -->
{#if data.features.drills}
	<a class="back" href="/ueben"><Icon name="back" size={18} />{t.drills.title}</a>
{:else}
	<a class="back" href="/profil"><Icon name="back" size={18} />{t.profile.title}</a>
{/if}
<PageHeader title={t.practice.title} lead={t.practice.lead} />

<div class="wrap">
	{#if data.practice}
		<PracticeTime {...data.practice} message={form && 'practiceMessage' in form ? form.practiceMessage : undefined} />
	{:else}
		<p class="msg error" role="alert">{t.practice.unavailable}</p>
	{/if}
</div>

<style>
	.wrap {
		max-width: 640px;
	}
</style>
