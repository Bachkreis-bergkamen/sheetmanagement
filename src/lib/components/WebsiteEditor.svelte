<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { FormState } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { guardUnsaved } from '#lib/unsaved.svelte.ts';
	import type { PageData } from '../../routes/website/$types';
	import Icon from './Icon.svelte';
	import Segmented from './Segmented.svelte';
	import WebsitePhoto from './WebsitePhoto.svelte';

	/**
	 * The live editor: the website itself in a frame, scaled down to fit. A click on a text or photo
	 * in it opens that one beside it, and what is typed shows in the frame at once, before it is
	 * saved. The two talk through postMessage; the messages are listed in
	 * docs/openapi.yaml (LiveToWebsite, LiveFromWebsite), which the website's tests read too.
	 */
	type Ready = Extract<PageData, { state: 'ready' }>;
	type Lang = 'de' | 'en';
	type Words = Record<Lang, string>;
	let {
		site,
		pages,
		choices,
		max,
		descriptionMax,
		pageId = $bindable(),
		saving,
		form,
		onsilent
	}: Pick<Ready, 'pages' | 'choices' | 'max' | 'descriptionMax'> & {
		site: NonNullable<Ready['site']>;
		pageId: string;
		saving: FormState;
		form: { key: string; message?: string; saved?: boolean } | null;
		/** Called when the website doesn't answer from the frame. */
		onsilent: () => void;
	} = $props();

	const e = t.website.live;
	/** How long the website may take to load before the list takes over. */
	const PATIENCE = 15_000;
	const WIDTHS = { computer: 1280, phone: 390 };

	// A new load brings a new pass; the frame keeps the address it started with.
	const src = untrack(() => site.src);
	const origin = untrack(() => new URL(site.url).origin);

	let frame = $state<HTMLIFrameElement>();
	let mounted = $state(false);
	let ready = $state(false);
	let lang = $state<Lang>('de');
	let device = $state<keyof typeof WIDTHS>('computer');
	let room = $state({ width: 0, height: 0 });
	const scale = $derived(Math.min(1, room.width / WIDTHS[device]) || 1);

	let selected = $state<{ kind: 'text' | 'photo'; key: string } | null>(null);
	/** What was typed and isn't saved, by text. */
	let drafts = $state<Record<string, Words>>({});

	const current = $derived(pages.find((page) => page.id === pageId) ?? pages[0]);
	const texts = $derived(new Map(pages.flatMap((page) => page.texts.map((text) => [text.key, text] as const))));
	const places = $derived(new Map(pages.flatMap((page) => page.photos.map((place) => [place.key, place] as const))));
	const text = $derived(selected?.kind === 'text' ? texts.get(selected.key) : undefined);
	const place = $derived(selected?.kind === 'photo' ? places.get(selected.key) : undefined);
	/** As the server keeps it: one line. */
	const tidy = (words: string) => words.replace(/\s+/g, ' ').trim();
	const changes = $derived(
		Object.entries(drafts).flatMap(([key, words]) => {
			const now = texts.get(key)?.now;
			const [de, en] = [tidy(words.de), tidy(words.en)];
			return now && (now.de !== de || now.en !== en) ? [{ key, de, en }] : [];
		})
	);
	guardUnsaved(() => changes.length > 0);

	const languages = [
		{ value: 'de', label: t.website.german },
		{ value: 'en', label: t.website.english }
	] satisfies { value: Lang; label: string }[];

	const tell = (message: Record<string, unknown>) => frame?.contentWindow?.postMessage($state.snapshot(message), origin);
	const tellText = (key: string) => tell({ live: 'text', key, ...(drafts[key] ?? texts.get(key)?.now) });
	const tellPhoto = (key: string, photo: unknown) => tell({ live: 'photo', key, photo });

	// Everything as it is now, when the website is ready and again after each save.
	$effect(() => {
		if (!ready) return;
		const state = {
			texts: Object.fromEntries([...texts].map(([key, { now }]) => [key, now])),
			photos: Object.fromEntries([...places].map(([key, { now }]) => [key, now ?? null]))
		};
		untrack(() => tell({ live: 'state', ...state, texts: { ...state.texts, ...drafts } }));
	});

	onMount(() => {
		if (narrow()) device = 'phone';
		// Only now, so that its first message finds someone listening.
		mounted = true;
		const timer = setTimeout(() => !ready && onsilent(), PATIENCE);
		return () => clearTimeout(timer);
	});

	function receive(event: MessageEvent) {
		if (event.origin !== origin || !frame || event.source !== frame.contentWindow) return;
		const message = (event.data ?? {}) as Record<string, unknown>;
		if (message.live === 'ready') {
			// Also after the frame loaded anew, which has to hear everything again.
			ready = false;
			void tick().then(() => {
				ready = true;
				go();
			});
		} else if (message.live === 'page') {
			if (message.lang === 'de' || message.lang === 'en') lang = message.lang;
			if (message.page !== at && pages.some((page) => page.id === message.page)) {
				at = pageId = String(message.page);
				close();
			}
		} else if (message.live === 'select' && (message.kind === 'text' || message.kind === 'photo')) {
			const key = String(message.key);
			if ((message.kind === 'text' ? texts : places).has(key)) void open(message.kind, key);
		}
	}

	const go = () => tell({ live: 'go', page: pageId, lang });

	/** The page the frame shows; another chosen above it leads the frame there. */
	let at = untrack(() => pageId);
	$effect(() => {
		if (pageId === at) return;
		at = pageId;
		untrack(() => {
			close();
			go();
		});
	});

	let panel = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	/** The answer to an earlier save, from before another text or photo was opened. */
	let seen = $state.raw<typeof form>(null);
	const narrow = () => matchMedia('(max-width: 900px)').matches;

	async function open(kind: 'text' | 'photo', key: string, scroll = false) {
		dropPreview();
		selected = { kind, key };
		seen = form;
		await tick();
		if (narrow()) {
			// The panel covers the lower half: what was tapped moves into what is left above it.
			stage?.scrollIntoView({ block: 'start' });
			setTimeout(() => tell({ live: 'select', key }), 200);
		} else if (scroll) tell({ live: 'select', key });
		panel?.querySelector<HTMLElement>(kind === 'text' ? `textarea[lang=${lang}]` : 'input:checked, input, button')?.focus({ preventScroll: true });
	}

	function close() {
		dropPreview();
		selected = null;
		tell({ live: 'select', key: null });
	}

	/** A photo that was only tried out goes back to the saved one. */
	function dropPreview() {
		if (place) tellPhoto(place.key, place.now ?? null);
	}

	function type(key: string, which: Lang, value: string) {
		drafts[key] = { ...(drafts[key] ?? texts.get(key)!.now), [which]: value };
		tellText(key);
	}

	function discard(keys: string[]) {
		for (const key of keys) {
			delete drafts[key];
			tellText(key);
		}
	}

	/** What was sent is saved; what was typed since then stays a draft. */
	function saved(sent: typeof changes) {
		for (const { key, de, en } of sent) {
			const draft = drafts[key];
			if (draft && tidy(draft.de) === de && tidy(draft.en) === en) delete drafts[key];
		}
	}
	let sent: typeof changes = [];
</script>

<svelte:window onmessage={receive} />

<div class="tools">
	<Segmented options={languages} value={lang} label={e.language} onchange={(next) => ((lang = next), go())} />
	<div class="device">
		<Segmented
			options={[
				{ value: 'computer', label: e.computer },
				{ value: 'phone', label: e.phone }
			]}
			bind:value={device}
			label={e.width}
		/>
	</div>
	<p class="muted hint">{e.hint}</p>
</div>

<div class="editor" class:open={selected}>
	<div class="stage" bind:this={stage} bind:clientWidth={room.width} bind:clientHeight={room.height}>
		{#if mounted}
			<iframe
				bind:this={frame}
				{src}
				title={e.preview}
				sandbox="allow-scripts allow-same-origin"
				class:ready
				style:width="{WIDTHS[device]}px"
				style:height="{room.height / scale}px"
				style:transform="scale({scale})"
				style:left="{(room.width - WIDTHS[device] * scale) / 2}px"
			></iframe>
		{/if}
		{#if !ready}<p class="loading muted" role="status">{e.loading}</p>{/if}
	</div>

	<section class="panel ui-card" class:idle={!selected} class:unused={!selected && !changes.length} aria-label={e.panel} bind:this={panel}>
		<div class="body">
			{#if selected}
				<div class="head">
					<h2>{text ? e.text : t.website.photos}</h2>
					<button class="btn ghost small" type="button" onclick={close}><Icon name="x" size={16} />{e.close}</button>
				</div>
			{/if}
			{#if text}
				{#each languages as { value: which, label } (which)}
					<label class="field" class:other={which !== lang}>
						{label}
						<textarea lang={which} maxlength={max} value={drafts[text.key]?.[which] ?? text.now[which]} oninput={(event) => type(text.key, which, event.currentTarget.value)}></textarea>
					</label>
				{/each}
				{#if form?.key === text.key && form.message}<p class="msg error" role="alert">{form.message}</p>
				{:else if text.check && !drafts[text.key]}<p class="msg info">{text.check === 'en' ? t.website.checkEnglish : t.website.checkGerman}</p>{/if}
				{#if drafts[text.key]}
					<div class="actions"><button class="btn ghost small" type="button" onclick={() => discard([text.key])}>{e.discard}</button></div>
				{:else if text.canUndo || text.changed}
					<form method="POST" action="?/undo" class="actions" use:enhance={saving.submit()}>
						<input type="hidden" name="key" value={text.key} />
						{#if text.canUndo}<button class="btn ghost small" disabled={saving.busy}><Icon name="history" size={16} />{t.website.undo}</button>{/if}
						{#if text.changed}<button class="btn ghost small" formaction="?/reset" disabled={saving.busy}>{t.website.reset}</button>{/if}
					</form>
				{/if}
				{#if text.at}<small class="muted">{t.website.changedAt(text.at)}</small>{/if}
			{:else if place}
				{#key place.key}
					<ul class="photo">
						<WebsitePhoto
							{place}
							{choices}
							max={descriptionMax}
							page={current.id}
							{saving}
							result={form?.key === place.key ? form : null}
							choosing
							onpreview={(photo) => tellPhoto(place.key, photo)}
						/>
					</ul>
				{/key}
			{:else}
				<h2>{current.title}</h2>
				<ul class="contents">
					{#each current.photos as one (one.key)}
						<li><button type="button" onclick={() => open('photo', one.key, true)}><Icon name="camera" size={16} /><span>{one.label}</span></button></li>
					{/each}
					{#each current.texts as one (one.key)}
						<li>
							<button type="button" onclick={() => open('text', one.key, true)}><Icon name="text" size={16} /><span {lang}>{(drafts[one.key] ?? one.now)[lang]}</span></button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		{#if changes.length}
			<form
				class="foot"
				method="POST"
				action="?/saveAll"
				use:enhance={saving.submit({
					onStart: () => (sent = changes),
					onSuccess: () => saved(sent),
					onFailure: (data) => data?.key && open('text', String(data.key), true)
				})}
			>
				<input type="hidden" name="changes" value={JSON.stringify(changes)} />
				<button class="btn" disabled={saving.busy}>{e.saveAll(changes.length)}</button>
				<button class="btn ghost" type="button" disabled={saving.busy} onclick={() => discard(Object.keys(drafts))}>{e.discardAll}</button>
			</form>
		{:else if form?.saved && form !== seen && !place}
			<p class="msg ok" role="status"><Icon name="check" size={16} />{t.website.saved}</p>
		{/if}
	</section>
</div>

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-4);
		margin-bottom: var(--space-4);
	}

	.hint {
		margin: 0;
		font-size: var(--text-sm);
	}

	.editor {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 360px;
		gap: var(--space-5);
		height: max(520px, calc(100dvh - 140px));
	}

	.stage {
		position: relative;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--radius-card);
		background: var(--surface-2);
	}

	iframe {
		position: absolute;
		top: 0;
		border: 0;
		background: #fff;
		opacity: 0;
		transform-origin: 0 0;
		transition: opacity 0.3s var(--ease);
	}

	iframe.ready {
		opacity: 1;
	}

	.loading {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
	}

	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-height: 0;
		padding: var(--space-4);
	}

	.body {
		display: grid;
		flex: 1;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		align-content: start;
		min-height: 0;
		/* Room for the focus ring, which the scrolling box would cut off. */
		margin: -4px;
		padding: 4px;
		overflow-y: auto;
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h2,
	.panel p {
		margin: 0;
	}

	textarea {
		field-sizing: content;
		min-height: 5rem;
		max-height: 16rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The panel is its card already. */
	.photo :global(li) {
		padding: 0;
		border: 0;
		background: none;
		box-shadow: none;
	}

	.contents button {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: 40px;
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--radius-control);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		text-align: start;
		cursor: pointer;
	}

	.contents button:hover {
		background: var(--surface-2);
	}

	.contents button :global(svg) {
		flex: none;
		color: var(--text-muted);
	}

	.contents span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.actions,
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.foot {
		padding-top: var(--space-3);
		border-top: 1px solid var(--border);
	}

	@media (pointer: coarse) {
		.contents button {
			min-height: var(--tap);
		}
	}

	/* No room beside the website: what was tapped opens from below, over it. */
	@media (max-width: 900px) {
		.editor {
			display: block;
			height: auto;
		}

		.stage {
			height: max(420px, calc(100dvh - 260px));
			scroll-margin-top: var(--space-3);
		}

		/* Room to scroll the website up to the header. */
		.editor.open {
			padding-bottom: 60dvh;
		}

		.open .stage {
			height: max(180px, calc(45dvh - var(--tabbar-height, 0px) - 5rem));
		}

		.panel {
			position: fixed;
			inset: auto 0 0 0;
			z-index: 9;
			max-height: 55dvh;
			border-radius: var(--radius-card) var(--radius-card) 0 0;
			box-shadow: 0 -8px 24px rgb(0 0 0 / 0.18);
		}

		.panel.idle .body,
		.panel.unused {
			display: none;
		}

		/* A phone shows the phone's width anyway. */
		.device {
			display: none;
		}

		/* The language on screen; the other one is a scroll away. */
		.other {
			order: 1;
		}

		.foot {
			padding-top: 0;
			border-top: 0;
		}
	}

	/* Above the tab bar, which only a phone has. */
	@media (max-width: 720px) {
		.panel {
			bottom: calc(var(--tabbar-height) + env(safe-area-inset-bottom));
		}
	}
</style>
