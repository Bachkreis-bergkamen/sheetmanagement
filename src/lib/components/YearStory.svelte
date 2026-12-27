<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { config } from '#lib/config/index.ts';
	import { dateFormat } from '#lib/events/format.ts';
	import { showError } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import { canSharePicture, pictureFile, savePicture, sharePicture } from '#lib/print/picture-file.ts';
	import type { YearPicture } from '#lib/print/year-picture.ts';
	import type { YearSlide } from '#lib/repertoire/year-story.ts';
	import Icon from './Icon.svelte';
	import Vine from './print/Vine.svelte';

	/**
	 * "Dein Jahr" as a story: full screen, one thing at a time, black and the orchestra's colour in
	 * turn. It goes on by a tap, a swipe or the arrow keys and never by itself, so nobody has to
	 * read against a clock. The last screen has the picture to share.
	 */
	interface Props {
		year: number;
		slides: YearSlide[];
		picture: YearPicture;
		shareText: string;
		cover: { field: string; ink: string };
		accentDark: string;
		onclose: () => void;
	}
	let { year, slides, picture, shareText, cover, accentDark, onclose }: Props = $props();

	const tx = t.myYear.story;
	let dialog = $state<HTMLDialogElement>();
	let at = $state(0);
	const slide = $derived(slides[at]);
	const last = $derived(at === slides.length - 1);
	const firstName = $derived(page.data.user?.name.split(' ')[0] ?? '');
	const bold = $derived(page.data.brand.look === 'bold');

	const monthName = (month: number, style: 'long' | 'narrow') => dateFormat(config.locale, { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1)));
	const go = (by: number) => (at = Math.min(slides.length - 1, Math.max(0, at + by)));

	function keys(event: KeyboardEvent) {
		if (event.key === 'ArrowRight') go(1);
		else if (event.key === 'ArrowLeft') go(-1);
		else return;
		event.preventDefault();
	}

	/** Where a finger or the mouse went down; a sideways stroke turns the page, a tap goes on (at the left edge back). */
	let down: { x: number; y: number } | null = null;
	function up(event: PointerEvent) {
		if (!down) return;
		const [dx, dy] = [event.clientX - down.x, event.clientY - down.y];
		down = null;
		if ((event.target as Element).closest('button')) return;
		if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return go(dx < 0 ? 1 : -1);
		if (Math.hypot(dx, dy) > 12) return;
		const box = dialog!.getBoundingClientRect();
		go(event.clientX - box.left < box.width * 0.3 ? -1 : 1);
	}

	/** A number that counts up once it is on screen; at once for those who asked for less motion. */
	const COUNT_MS = 900;
	const countUp = (value: number) => (node: HTMLElement) => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches || value < 2) return;
		let frame = 0;
		const began = performance.now();
		const step = (now: number) => {
			const share = Math.min(1, Math.max(0, now - began) / COUNT_MS);
			node.textContent = String(Math.round(value * (1 - (1 - share) ** 3)));
			if (share < 1) frame = requestAnimationFrame(step);
		};
		step(began);
		return () => cancelAnimationFrame(frame);
	};

	let file = $state.raw<File>();
	let failed = $state(false);
	/** Ready before "Teilen": the share sheet only opens right after a tap. */
	const draw = (canvas: HTMLCanvasElement) => {
		if (file || failed) return;
		import('#lib/print/year-picture.ts')
			.then(({ drawYearPicture }) => drawYearPicture(canvas, picture, { name: page.data.orchestraName, logo: page.data.logo, bold, cover, accentDark }))
			.then(() => pictureFile(canvas, `${picture.title} ${year}`))
			.then((made) => (file = made))
			.catch((error) => {
				console.error('Drawing the year failed:', error);
				failed = true;
			});
	};
	/** The finished picture, to show again when one comes back to the last screen. */
	let drawn = $state('');
	$effect(() => {
		if (!file) return;
		const url = (drawn = URL.createObjectURL(file));
		return () => URL.revokeObjectURL(url);
	});
	async function share() {
		if (!(await sharePicture(file!, shareText))) showError(tx.pictureFailed);
	}

	// "Weiter" is gone on the last screen: the keyboard goes on with what is there instead.
	$effect(() => {
		if (last) dialog?.querySelector<HTMLElement>('.foot button')?.focus({ preventScroll: true });
	});

	// The page behind stands still.
	onMount(() => {
		const { overflow } = document.documentElement.style;
		document.documentElement.style.overflow = 'hidden';
		return () => (document.documentElement.style.overflow = overflow);
	});
</script>

<svelte:window onkeydown={keys} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (tapping is a shortcut for the buttons below) -->
<dialog
	bind:this={dialog}
	class="story"
	class:colour={at % 2 === 1}
	aria-label={tx.label(year)}
	style="--field:{cover.field};--field-ink:{cover.ink}"
	{onclose}
	onpointerdown={(event) => (down = { x: event.clientX, y: event.clientY })}
	onpointerup={up}
	onpointercancel={() => (down = null)}
	{@attach (node) => node.showModal()}
>
	{#if bold}
		<img class="emblem" src={page.data.logo} alt="" draggable="false" />
		<Vine /><Vine end />
	{/if}
	<div class="top">
		<ol class="progress" aria-hidden="true">
			{#each slides as { kind }, i (kind)}<li class:done={i <= at}></li>{/each}
		</ol>
		<button type="button" class="round" onclick={() => dialog?.close()} aria-label={tx.close}><Icon name="x" size={20} /></button>
	</div>

	<div class="slide {slide.kind}" aria-live="polite">
		{#key at}
			<span class="sr-only">{tx.position(at + 1, slides.length)}</span>
			{#if slide.kind === 'start'}
				<p class="say rise">{tx.start.small(firstName)}</p>
				<p class="huge words rise">{tx.start.big(year)}</p>
			{:else if slide.kind === 'concerts'}
				{@render count(slide.count, tx.concerts)}
				<ul class="names script">
					{#each slide.titles as title, i (i)}<li class="rise" style="--i:{i + 2}">{title}</li>{/each}
				</ul>
			{:else if slide.kind === 'rehearsals'}
				{@render count(slide.count, tx.rehearsals(slide.count))}
				<ol class="months rise" aria-hidden="true">
					{#each slide.months as rehearsals, month (month)}
						<li class:lead={month === slide.busiest}>
							<span class="bar" style="--share:{rehearsals / Math.max(...slide.months)};--i:{month}"></span>
							<span>{monthName(month, 'narrow')}</span>
						</li>
					{/each}
				</ol>
				{#if slide.busiest !== undefined}<p class="say small rise">{tx.busiest(monthName(slide.busiest, 'long'))}</p>{/if}
			{:else if slide.kind === 'pieces'}
				{@render count(slide.count, tx.pieces(slide.count))}
				{#if slide.composer}<p class="say small rise">{tx.composer(slide.composer.name, slide.composer.pieces)}</p>{/if}
			{:else if slide.kind === 'debuts'}
				<p class="big rise">{tx.debuts}</p>
				<ul class="names">
					{#each slide.titles as title, i (i)}<li class="rise" style="--i:{i + 1}">{title}</li>{/each}
				</ul>
				<p class="say small rise">{tx.debutsLead}</p>
			{:else if slide.kind === 'practice'}
				<!-- From ten hours on without the minutes, so the time stays on one line. -->
				<p class="big rise">{t.practice.duration(slide.seconds < 36_000 ? slide.seconds : slide.seconds - (slide.seconds % 3600))}</p>
				<p class="say rise">{tx.practice}</p>
				<div class="days" aria-hidden="true">
					{#each { length: slide.days }, i (i)}<span style="--i:{Math.min(i, 60)}"></span>{/each}
				</div>
				<p class="say small rise">{tx.practiceDays(slide.days)}</p>
				<p class="private rise"><Icon name="shield" size={14} />{tx.private}</p>
			{:else}
				<p class="big closing rise">{tx.end}</p>
				{#if failed}
					<p class="say small" role="alert">{tx.pictureFailed}</p>
				{:else}
					<div class="picture rise" role="img" aria-label={tx.picture(year)}>
						{#if drawn}<img src={drawn} alt="" draggable="false" />{:else}<canvas {@attach draw}></canvas>{/if}
					</div>
				{/if}
			{/if}
		{/key}
	</div>

	<div class="foot">
		{#if last}
			<button type="button" class="round" onclick={() => (at = 0)} aria-label={tx.again} title={tx.again}><Icon name="refresh" size={20} /></button>
			{#if !failed}
				{#if canSharePicture(file)}<button type="button" class="main" onclick={share}><Icon name="share" size={18} />{tx.share}</button>{/if}
				<button type="button" class={canSharePicture(file) ? 'round' : 'main'} disabled={!file} onclick={() => savePicture(file!)} aria-label={tx.save} title={tx.save}>
					<Icon name="download" size={18} />{#if !canSharePicture(file)}{tx.save}{/if}
				</button>
			{/if}
		{:else}
			<button type="button" class="round" disabled={at === 0} onclick={() => go(-1)} aria-label={tx.back}><Icon name="back" size={20} /></button>
			<!-- svelte-ignore a11y_autofocus (a dialog puts the keyboard on its main action) -->
			<button type="button" class="main" autofocus onclick={() => go(1)}>{tx.next}<Icon name="chevron" size={18} /></button>
		{/if}
	</div>
</dialog>

{#snippet count(value: number, words: string)}
	<p class="count rise"><span class="sr-only">{value} {words}</span><span class="huge" aria-hidden="true" {@attach countUp(value)}>{value}</span></p>
	<p class="say rise" aria-hidden="true">{words}</p>
{/snippet}

<style>
	/* Always black, or the orchestra's own colour, in both schemes: the posters' two faces. */
	.story {
		--paper: #0b0b0a;
		--ink: #f2eee4;
		--loud: var(--accent-dark, var(--brand));
		--vine: color-mix(in oklab, var(--loud) 45%, var(--paper));
		--vine-width: 26%;
		/* Clear of the progress above and the buttons below. */
		--vine-y: 10%;
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: max(var(--space-4), env(safe-area-inset-top)) var(--space-5) max(var(--space-5), env(safe-area-inset-bottom));
		overflow: hidden;
		border: 0;
		background: var(--paper);
		color: var(--ink);
		touch-action: pan-y;
		user-select: none;
		cursor: pointer;
		transition:
			background 0.25s var(--ease),
			color 0.25s var(--ease);
	}

	.story[open] {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: var(--space-4);
	}

	.story.colour {
		--paper: var(--field);
		--ink: var(--field-ink);
		--loud: var(--field-ink);
	}

	.story::backdrop {
		background: rgb(0 0 0 / 0.75);
	}

	/* On a laptop it is a sheet as tall as the window, shaped like a phone. */
	@media (min-width: 640px) {
		.story {
			inset: 0;
			width: min(460px, 100vw);
			height: min(820px, 100dvh - 2 * var(--space-5));
			margin: auto;
			border-radius: var(--radius-l);
		}
	}

	.emblem {
		position: absolute;
		inset: 0;
		width: 130%;
		height: 100%;
		margin-left: -15%;
		object-fit: contain;
		opacity: 0.1;
		pointer-events: none;
	}

	.top,
	.foot,
	.slide {
		position: relative;
	}

	.top {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	.progress {
		display: flex;
		flex: 1;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.progress li {
		flex: 1;
		height: 4px;
		border-radius: var(--radius-hair);
		background: color-mix(in oklab, var(--ink) 25%, transparent);
	}

	.progress li.done {
		background: var(--ink);
	}

	.slide {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-3);
		min-height: 0;
		overflow-y: auto;
		text-align: center;
	}

	p,
	ul,
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.huge,
	.big {
		color: var(--loud);
		font-family: var(--font-display);
		font-weight: 700;
		line-height: 0.95;
		text-wrap: balance;
	}

	.huge {
		font-size: calc(var(--text-headline) * 3);
		font-variant-numeric: tabular-nums;
	}

	.huge.words {
		font-size: calc(var(--text-headline) * 1.75);
	}

	.big {
		font-size: calc(var(--text-headline) * 1.25);
	}

	.closing {
		font-size: var(--text-3xl);
	}

	.say {
		max-width: 22rem;
		font-size: var(--text-xl);
		font-weight: 600;
		text-wrap: balance;
	}

	.say.small {
		font-size: var(--text-lg);
		font-weight: 400;
	}

	.names {
		display: grid;
		gap: var(--space-2);
		margin-block: var(--space-3);
		font-size: var(--text-xl);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	/* A concert's title in the script of its poster. */
	.names.script {
		color: var(--loud);
		font-family: var(--font-script);
		font-size: var(--text-3xl);
		font-weight: 400;
		line-height: 1.2;
	}

	.months {
		display: grid;
		grid-template-columns: repeat(12, 1fr);
		gap: var(--space-1);
		width: min(100%, 20rem);
		margin-top: var(--space-4);
		font-size: var(--text-xs);
		font-weight: 600;
	}

	.months li {
		display: grid;
		grid-template-rows: 120px auto;
		align-items: end;
		justify-items: center;
		gap: var(--space-1);
	}

	.bar {
		width: 100%;
		height: max(4px, calc(var(--share) * 100%));
		border-radius: var(--radius-xs) var(--radius-xs) 0 0;
		background: color-mix(in oklab, var(--loud) 55%, var(--paper));
		transform-origin: bottom;
		animation: grow 0.5s var(--ease) calc(var(--i) * 40ms) backwards;
	}

	.lead .bar {
		background: var(--loud);
	}

	.days {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 5px;
		max-width: 18rem;
		margin-block: var(--space-3);
	}

	.days span {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--loud);
		animation: appear 0.3s var(--ease) calc(var(--i) * 20ms) backwards;
	}

	.private {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-width: 20rem;
		font-size: var(--text-sm);
	}

	.picture {
		display: grid;
		min-height: 0;
		border-radius: var(--radius-m);
		box-shadow: 0 0 0 1px color-mix(in oklab, var(--ink) 20%, transparent);
		overflow: hidden;
	}

	.picture canvas,
	.picture img {
		display: block;
		width: auto;
		height: min(52dvh, 440px);
		aspect-ratio: 9 / 16;
	}

	.foot {
		display: flex;
		justify-content: center;
		gap: var(--space-3);
	}

	.round,
	.main {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		height: 48px;
		border: 0;
		border-radius: var(--radius-pill);
		background: color-mix(in oklab, var(--ink) 14%, var(--paper));
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.round {
		flex: none;
		width: 48px;
	}

	.main {
		flex: 0 1 16rem;
		background: var(--loud);
		color: var(--paper);
	}

	button:disabled {
		visibility: hidden;
	}

	button:focus-visible {
		outline: 3px solid var(--ink);
		outline-offset: 3px;
	}

	.rise {
		animation: rise 0.5s var(--ease) calc(var(--i, 0) * 90ms) backwards;
	}

	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 18px;
		}
	}

	@keyframes grow {
		from {
			scale: 1 0;
		}
	}

	@keyframes appear {
		from {
			opacity: 0;
			scale: 0.3;
		}
	}
</style>
