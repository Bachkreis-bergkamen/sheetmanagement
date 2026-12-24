<script lang="ts">
	import * as t from '#lib/i18n/texts.ts';
	import { countTodo, groupTodo } from '#lib/todo.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Title from '#lib/components/Title.svelte';
	import TodoRow from '#lib/components/TodoRow.svelte';

	let { data } = $props();

	const groups = $derived(groupTodo(data.items));
</script>

<Title title={t.todo.title} />
<PageHeader title={t.todo.title} lead={t.todo.lead} />

{#if groups.length}
	<div class="groups">
		{#each groups as group (group.key)}
			<section aria-labelledby="todo-{group.key}">
				<h2 class="ui-label" id="todo-{group.key}">{t.todo.kinds[group.key]} <span class="n">{countTodo(group.items)}</span></h2>
				<ul class="ui-list">
					{#each group.items as item, index (index)}
						<li><TodoRow {item} today={data.today} /></li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
{:else}
	<p class="msg info"><Icon name="check" size={18} />{t.todo.empty}</p>
{/if}

<style>
	.groups {
		display: grid;
		gap: var(--space-5);
	}

	section {
		display: grid;
		gap: var(--space-2);
	}

	.n {
		margin-left: var(--space-1);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
