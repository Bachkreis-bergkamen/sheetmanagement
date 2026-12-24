<script lang="ts">
	import Icon from '../Icon.svelte';

	/** The cross that takes a line off a list before it is sent. */
	let { label, disabled = false, onclick }: { label: string; disabled?: boolean; onclick: () => void } = $props();
</script>

<button type="button" aria-label={label} title={label} {disabled} {onclick}><Icon name="x" size={16} /></button>

<style>
	button {
		background: none;
		border: 0;
		padding: 0.5rem;
		cursor: pointer;
		color: inherit;
	}
</style>
