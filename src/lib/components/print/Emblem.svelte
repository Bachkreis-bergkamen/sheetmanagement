<script lang="ts">
	import { page } from '$app/state';
	import { DEFAULT_LOGO, shownLogo } from '#lib/branding.ts';

	/** The orchestra's logo: the built-in one as lettering in the colour of the text around it, any other as it is. */
	const builtIn = $derived(page.data.logo === shownLogo(DEFAULT_LOGO));
</script>

{#if builtIn}
	<svg viewBox="0 0 256 256" aria-hidden="true"><use href="/logo-line.svg#lettering" /></svg>
{:else}
	<img src={page.data.logo} alt="" />
{/if}

<style>
	svg,
	img {
		display: block;
		width: 100%;
		fill: currentColor;
	}
</style>
