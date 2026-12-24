<script lang="ts">
	import { page } from '$app/state';
	import { showError, showToast } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { invitationText } from '#lib/print/invitation.ts';
	import { drawInvitePoster, SIZES, type PictureColour, type PictureFormat } from '#lib/print/invite-poster.ts';
	import Icon from '../Icon.svelte';
	import Segmented from '../Segmented.svelte';
	import type { EventData } from './types.ts';

	/** Inviting friends and family (#608): the concert's picture and a text, for the phone's share sheet or to save and copy. */
	let { invite, onclose }: { invite: NonNullable<EventData['invite']>; onclose: () => void } = $props();

	const tx = t.concertInvite;
	const id = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let format = $state<PictureFormat>('post');
	let colour = $state<PictureColour>('colour');
	// The member's own from here on, also when the page reads its data again.
	// svelte-ignore state_referenced_locally
	let text = $state(invitationText(invite.invitation));
	/** The picture as a file, ready before "Teilen": the share sheet only opens right after a tap. */
	let picture = $state.raw<File>();
	let failed = $state(false);
	const sharable = $derived(!!picture && !!navigator.canShare?.({ files: [picture] }));

	const draw = (canvas: HTMLCanvasElement) => {
		const [choice, brand] = [{ format, colour }, { name: page.data.orchestraName, logo: page.data.logo, bold: page.data.brand.look === 'bold', cover: invite.cover, accentDark: invite.accentDark }];
		let gone = false;
		picture = undefined;
		drawInvitePoster(canvas, invite.invitation, brand, choice)
			.then(() => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')))
			.then((blob) => {
				if (!blob) throw new Error('No picture');
				if (!gone) picture = new File([blob], `${invite.invitation.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.png`, { type: 'image/png' });
			})
			.catch((error) => {
				console.error('Drawing an invitation failed:', error);
				failed = true;
			});
		return () => (gone = true);
	};

	async function share() {
		try {
			await navigator.share({ files: [picture!], text });
		} catch (error) {
			// Closing the share sheet isn't an error.
			if ((error as DOMException).name !== 'AbortError') showError(t.common.copyFailed);
		}
	}

	function save() {
		const link = document.createElement('a');
		link.href = URL.createObjectURL(picture!);
		link.download = picture!.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			showToast(t.common.copied, 4000);
		} catch {
			showError(t.common.copyFailed);
		}
	}
</script>

<dialog bind:this={dialog} aria-labelledby="{id}-title" {onclose} {@attach (node) => node.showModal()}>
	<header>
		<h2 id="{id}-title">{tx.title}</h2>
		<p class="ui-hint">{tx.lead}</p>
	</header>
	{#if failed}
		<p class="msg error picture" role="alert">{tx.failed}</p>
	{:else}
		<div class="picture" role="img" aria-label={tx.picture(invite.invitation.title)}>
			{#key `${format} ${colour}`}
				<canvas width={SIZES[format].width} height={SIZES[format].height} class={format} {@attach draw}></canvas>
			{/key}
		</div>
	{/if}
	<div class="words">
		{#if !failed}
			<div class="choices">
				<Segmented label={tx.format} bind:value={format} options={[{ value: 'post', label: tx.formats.post }, { value: 'story', label: tx.formats.story }]} />
				<Segmented label={tx.colour} bind:value={colour} options={[{ value: 'colour', label: tx.colours.colour }, { value: 'black', label: tx.colours.black }]} />
			</div>
		{/if}
		<label class="field">
			<span>{tx.text}</span>
			<textarea bind:value={text} rows="9"></textarea>
			<small>{tx.textHint}</small>
		</label>
		<div class="actions">
			{#if sharable}<button class="btn" type="button" onclick={share}><Icon name="share" size={18} />{tx.share}</button>{/if}
			{#if !failed}<button class="btn {sharable ? 'ghost' : ''}" type="button" disabled={!picture} onclick={save}><Icon name="download" size={18} />{tx.save}</button>{/if}
			<button class="btn ghost" type="button" onclick={copy}><Icon name="text" size={18} />{tx.copy}</button>
			<button class="btn ghost" type="button" onclick={() => dialog?.close()}>{tx.close}</button>
		</div>
	</div>
</dialog>

<style>
	dialog {
		width: min(50rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 2rem);
		overflow-y: auto;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-m);
		padding: var(--space-5);
		color: inherit;
		background: var(--surface);
	}
	dialog[open] {
		display: grid;
		grid-template: 'head head' auto 'picture words' 1fr / minmax(0, 18rem) minmax(0, 1fr);
		gap: var(--space-4) var(--space-5);
	}
	header {
		grid-area: head;
	}
	h2 {
		margin: 0;
		font-size: var(--text-xl);
	}
	header p {
		margin: var(--space-1) 0 0;
	}
	.picture {
		grid-area: picture;
		display: grid;
		place-items: center;
	}
	canvas {
		width: 100%;
		height: auto;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-s, 0.5rem);
	}
	/* As high as a message, so the window doesn't jump between the two. */
	.story {
		width: 70.3%;
	}
	.words {
		grid-area: words;
		display: grid;
		align-content: start;
		gap: var(--space-4);
	}
	.choices,
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.actions button {
		flex: 1 1 auto;
	}
	@media (max-width: 40rem) {
		dialog {
			padding: var(--space-4);
		}
		dialog[open] {
			grid-template: 'head' auto 'picture' auto 'words' auto / minmax(0, 1fr);
		}
		.picture {
			justify-self: center;
			width: min(100%, 15rem);
		}
	}
</style>
