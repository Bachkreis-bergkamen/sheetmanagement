<script lang="ts" generics="Key extends string">
	/** A piece's page one subject at a time: large tabs, and the arrow keys move between them. */
	let {
		tabs,
		current = $bindable(),
		label
	}: {
		tabs: { key: Key; label: string }[];
		current: Key;
		label: string;
	} = $props();

	let buttons = $state<HTMLButtonElement[]>([]);
	function move(event: KeyboardEvent, i: number) {
		const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (!step) return;
		event.preventDefault();
		const next = (i + step + tabs.length) % tabs.length;
		current = tabs[next].key;
		buttons[next]?.focus();
	}
</script>

<div class="tabs no-print" role="tablist" aria-label={label}>
	{#each tabs as tab, i (tab.key)}
		<button
			bind:this={buttons[i]}
			type="button"
			role="tab"
			id="tab-{tab.key}"
			aria-controls="panel-{tab.key}"
			aria-selected={tab.key === current}
			tabindex={tab.key === current ? 0 : -1}
			onclick={() => (current = tab.key)}
			onkeydown={(event) => move(event, i)}>{tab.label}</button
		>
	{/each}
</div>

<style>
	/* The same track as the organisers' tabs, across the whole page, so each is easy to hit. */
	.tabs {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		gap: var(--space-1);
		margin-bottom: var(--space-5);
		padding: 4px;
		border-radius: var(--radius-pill);
		background: var(--surface-2);
	}

	button {
		min-height: var(--tap);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text-muted);
		font: inherit;
		font-size: var(--text-md);
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--fast) var(--ease),
			color var(--fast) var(--ease);
	}

	button:hover {
		color: var(--text);
	}

	button[aria-selected='true'] {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow);
	}
</style>
