<script lang="ts">
	import type { PageProps } from './$types';

	/** The jobs they took for the next dates (#298). */
	let { data }: Pick<PageProps, 'data'> = $props();
</script>

<section class="ui-card feed" id="dienste">
	<ul class="lent">
		{#each data.duties as duty (duty.id)}
			<li>
				<a href={duty.href}><strong>{duty.task}</strong></a>
				<span class="muted small">{[duty.event, duty.day, duty.time].filter(Boolean).join(' · ')}</span>
			</li>
		{/each}
	</ul>
</section>
