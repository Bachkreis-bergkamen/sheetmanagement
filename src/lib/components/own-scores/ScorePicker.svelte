<script lang="ts">
	import Icon from '../Icon.svelte';

	/** A button that picks PDFs or photos from the device. */
	let { label, ghost = false, onpick }: { label: string; ghost?: boolean; onpick: (files: File[]) => void } = $props();

	function pick(input: HTMLInputElement) {
		const files = [...(input.files ?? [])];
		input.value = '';
		if (files.length) onpick(files);
	}
</script>

<label class="btn pick" class:ghost>
	<Icon name="plus" size={16} />{label}
	<input type="file" accept="application/pdf,.pdf,image/*" multiple onchange={(event) => pick(event.currentTarget)} />
</label>

<style>
	.pick {
		position: relative;
		width: fit-content;
		cursor: pointer;
	}

	/* The button around it is what's seen; the field stays reachable by keyboard. */
	input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.pick:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
