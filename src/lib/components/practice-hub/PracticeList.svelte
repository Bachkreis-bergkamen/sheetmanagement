<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import Icon from '../Icon.svelte';

	/** The pieces the member marked on "Meine Noten" (#603): a tap opens their part, "Sitzt" takes a piece off. */
	let { pieces }: { pieces: { id: string; title: string; part: string | null; href: string }[] } = $props();

	const tx = t.practiceList;
	const saving = new FormState();
</script>

<section class="ui-card list" id="uebeliste" aria-labelledby="uebeliste-titel">
	<div>
		<h2 id="uebeliste-titel">{tx.title}</h2>
		<p class="ui-hint">{tx.lead}</p>
	</div>
	<ul>
		{#each pieces as piece (piece.id)}
			<li>
				<a href={piece.href}>
					<strong>{piece.title}</strong>
					<span class="ui-hint">{piece.part ?? tx.noPart}</span>
				</a>
				<form method="POST" action="/meine-noten?/practiceList" use:enhance={saving.submit({ stay: true })}>
					<input type="hidden" name="stueck" value={piece.id} />
					<button class="btn secondary small" disabled={saving.busy} aria-label={tx.donePiece(piece.title)}><Icon name="check" size={14} />{tx.done}</button>
				</form>
			</li>
		{/each}
	</ul>
</section>

<style>
	.list {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-5);
		scroll-margin-top: calc(var(--header-height) + var(--space-4));
	}

	h2 {
		font-size: var(--text-lg);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	li + li {
		border-top: 1px solid var(--hairline);
	}

	a {
		display: grid;
		flex: 1;
		min-width: 0;
		padding: var(--space-3) 0;
		color: inherit;
	}

	a:hover strong {
		color: var(--accent);
	}

	@media (max-width: 480px) {
		.list {
			padding: var(--space-4);
		}
	}
</style>
