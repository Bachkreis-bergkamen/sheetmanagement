<script lang="ts">
	import { enhance } from '$app/forms';
	import { onDestroy } from 'svelte';
	import { preparePhoto, type PreparedPhoto } from '#lib/album/resize.ts';
	import { FormState, showError } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { INSTRUMENT_PHOTOS_PER_UPLOAD, PHOTO_NOTE_MAX } from '#lib/lending/photos.ts';
	import Icon from './Icon.svelte';
	import PhotoStrip from './PhotoStrip.svelte';

	/** Photos of a lent instrument's condition (#296), on its page: the ones there are, and adding more. */
	interface Props {
		photos: { id: string; day: string; note?: string }[];
		today: string;
		form: { photoMessage?: string; photosSaved?: number; photosMissed?: number; photoRemoved?: boolean } | null;
	}
	let { photos, today, form }: Props = $props();

	const p = t.lending.photos;
	const u = t.album.upload;
	const saving = new FormState();
	let open = $state(false);
	let preparing = $state(false);
	let prepared = $state<PreparedPhoto[]>([]);

	// Made smaller on the device first (resize.ts), which also takes the location out.
	async function choose(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const files = [...(input.files ?? [])];
		const room = INSTRUMENT_PHOTOS_PER_UPLOAD - prepared.length;
		if (files.length > room) showError(t.album.problems.tooMany(INSTRUMENT_PHOTOS_PER_UPLOAD));
		preparing = true;
		for (const file of files.slice(0, room)) {
			try {
				prepared.push(await preparePhoto(file));
			} catch {
				showError(u.unreadable(file.name));
			}
		}
		preparing = false;
		input.value = '';
	}

	/** Takes the first `count` out of the selection. */
	function drop(count: number) {
		for (const photo of prepared.slice(0, count)) URL.revokeObjectURL(photo.preview);
		prepared = prepared.slice(count);
	}
	onDestroy(() => drop(prepared.length));

	/** Names the chosen photos in the form, so the same ones sent again aren't saved twice. */
	const signature = $derived(prepared.map((photo) => `${photo.name}:${photo.full.size}`).join('|'));
	const send = $derived(
		saving.submit({
			onStart: ({ formData }) => {
				for (const photo of prepared) {
					formData.append('photo', new File([photo.full], 'foto.jpg', { type: photo.full.type }));
					formData.append('thumb', new File([photo.thumb], 'klein.jpg', { type: photo.thumb.type }));
					formData.append('size', `${photo.width},${photo.height}`);
				}
			},
			// What didn't arrive stays selected, to send again.
			onSuccess: (answer) => {
				drop(Number(answer?.photosSaved ?? prepared.length));
				open = prepared.length > 0;
			}
		})
	);
</script>

<section class="section" aria-labelledby="photos-title">
	<h2 id="photos-title" class="ui-label">{p.title}</h2>
	{#if form?.photoMessage}<p class="msg error" role="alert">{form.photoMessage}</p>{/if}
	{#if form?.photosMissed}<p class="msg error" role="alert">{u.partly(form.photosSaved ?? 0, form.photosMissed)}</p>
	{:else if form?.photosSaved}<p class="msg ok" role="status"><Icon name="check" size={16} />{u.sentApproved(form.photosSaved)}</p>{/if}
	{#if form?.photoRemoved}<p class="msg ok" role="status"><Icon name="check" size={16} />{p.removed}</p>{/if}

	{#if photos.length}
		<PhotoStrip {photos}>
			{#snippet action(photo)}
				<form method="POST" action="?/removePhoto" use:enhance={saving.submit()} onsubmit={(event) => confirm(p.removeQuestion) || event.preventDefault()}>
					<input type="hidden" name="photo" value={photo.id} />
					<button class="btn small ghost" disabled={saving.busy} aria-label="{p.remove}: {photo.note ?? photo.day}"><Icon name="trash" size={14} /></button>
				</form>
			{/snippet}
		</PhotoStrip>
	{:else}
		<p class="muted">{p.none}</p>
	{/if}

	<details class="ui-card ui-disclosure" bind:open>
		<summary><Icon name="plus" size={16} />{p.add}</summary>
		<form method="POST" action="?/addPhotos" enctype="multipart/form-data" use:enhance={send}>
			<input type="hidden" name="files" value={signature} />
			<p class="muted">{p.lead}</p>
			<label class="btn secondary pick">
				<Icon name="camera" size={16} />{u.choose}
				<input type="file" accept="image/*" multiple onchange={choose} disabled={preparing || saving.busy} />
			</label>
			{#if preparing}<p class="muted" role="status">{u.preparing}</p>{/if}
			{#if prepared.length}
				<ul class="previews" aria-label={u.ready(prepared.length)}>
					{#each prepared as photo (photo.preview)}<li><img src={photo.preview} alt={photo.name} /></li>{/each}
				</ul>
				<label class="field">
					{p.day}
					<input name="day" type="date" max={today} value={today} />
				</label>
				<label class="field">
					{p.note}
					<input name="note" maxlength={PHOTO_NOTE_MAX} placeholder={p.noteHint} />
				</label>
				<div class="ui-actions">
					<button class="btn" disabled={saving.busy || preparing}><Icon name="check" size={16} />{u.send(prepared.length)}</button>
					<button type="button" class="btn ghost" onclick={() => drop(prepared.length)} disabled={saving.busy}>{u.clear}</button>
				</div>
			{/if}
		</form>
	</details>
</section>

<style>
	.section {
		display: grid;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.section > h2,
	.section > .msg {
		margin: 0;
	}

	.muted {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	form {
		display: grid;
		gap: var(--space-3);
	}

	.pick {
		justify-self: start;
		cursor: pointer;
	}

	/* The button around it is what's seen; the field stays reachable by keyboard. */
	.pick input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.pick:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.previews {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.previews img {
		display: block;
		width: 88px;
		height: 88px;
		border-radius: var(--radius-control);
		object-fit: cover;
	}
</style>
