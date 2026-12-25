<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import * as t from '#lib/i18n/texts.ts';
</script>

<!-- What the app keeps about the member, as one file (#158, Art. 15 GDPR). -->
<section class="ui-card feed">
	<p class="muted">{t.myData.lead}</p>
	<div class="feed-actions">
		<a class="btn secondary" href="/profil/daten.json" download data-sveltekit-reload><Icon name="download" size={16} />{t.myData.download}</a>
	</div>
	<p class="muted small">{t.myData.hint}</p>
</section>
