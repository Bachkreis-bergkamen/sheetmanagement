<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import LegalPage from '#lib/components/LegalPage.svelte';

	let { data } = $props();
</script>

<LegalPage text={data.text} contact={data.contact} showContact other={{ href: '/nutzungsbedingungen', label: t.legalPage.links.terms }} />
