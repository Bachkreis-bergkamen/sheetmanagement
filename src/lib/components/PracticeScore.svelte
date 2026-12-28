<script lang="ts" module>
	/** A score that isn't the archive's: read from and written to this device (src/lib/practice/own-scores.ts). */
	export interface LocalScore {
		read: (file: string) => Promise<ArrayBuffer>;
		keep: KeepMarks;
	}
</script>

<script lang="ts">
	import { showError, showToast, toast } from '#lib/forms.svelte.ts';
	import * as t from '#lib/i18n/texts.ts';
	import type { OpenScore } from '#lib/music/score-reader.ts';
	import { FloatingBar } from '#lib/practice/floating-bar.svelte.ts';
	import type { Stroke } from '#lib/practice/marks.ts';
	import { OpenTools } from '#lib/practice/open-tools.svelte.ts';
	import { PageCanvases, pdfDrawing } from '#lib/practice/page-canvases.ts';
	import { pageKey } from '#lib/practice/page-keys.ts';
	import { PageLeaf } from '#lib/practice/page-leaf.ts';
	import { fittedFor, keepView, modeFor, readView, shownPages, turnTo, type Mode, type View } from '#lib/practice/page-view.ts';
	import { PageMarks, type KeepMarks } from '#lib/practice/page-marks.svelte.ts';
	import { PageZoom } from '#lib/practice/page-zoom.svelte.ts';
	import { Pen } from '#lib/practice/pen.svelte.ts';
	import { PhoneLayout, toolsSheet } from '#lib/practice/phone-layout.svelte.ts';
	import { keepUnder, Pinch, spotOn } from '#lib/practice/pinch.ts';
	import { dockFor, lying, pileFor } from '#lib/practice/score-layout.ts';
	import { SectionOffers, type Offer } from '#lib/practice/section-offers.svelte.ts';
	import { boxesFor, pageUnder, pointOn } from '#lib/practice/sheet-boxes.ts';
	import type { ScoreFollower } from '#lib/practice/score-follower.svelte.ts';
	import { ToolSpots } from '#lib/practice/tool-spots.svelte.ts';
	import { flushSync, untrack, type Snippet } from 'svelte';
	import PracticeDock from './PracticeDock.svelte';
	import FollowBar from './practice-score/FollowBar.svelte';
	import FollowLayer from './practice-score/FollowLayer.svelte';
	import MarksLayer from './practice-score/MarksLayer.svelte';
	import { musicShown } from '#lib/vitals/collect.ts';
	import OfferBar from './practice-score/OfferBar.svelte';
	import PenBar from './practice-score/PenBar.svelte';
	import ScoreBar from './practice-score/ScoreBar.svelte';
	import ScoreControls from './practice-score/ScoreControls.svelte';

	/**
	 * A part in the practice viewer: one page at a time, fitted to the screen or to its width,
	 * turned by tapping the left or right half, with the arrow and page keys, or a page-turn
	 * pedal (they send those keys). Full screen on request, with the controls above the page,
	 * never over it (#235). With the pen, the member's own marks go on the page, drawn or as
	 * symbols placed with a tap; they are saved a moment after the pen stops. They can be offered
	 * to the others who play the part, who take them over, all or one by one, or decline.
	 * Zoomed with two fingers, a trackpad pinch or the + and − buttons, e.g. to write between
	 * the staves; the page is drawn sharp again once the fingers rest.
	 *
	 * The bars and the marks are components of their own (practice-score/), the rest is in
	 * #lib/practice: drawing the pages (PageCanvases), turning them (PageLeaf), the pinch (Pinch)
	 * and the pen's maths (sheet-boxes). What stays here ties them to the stage.
	 */
	let {
		file,
		local,
		marks: saved,
		tools = [],
		panel,
		pen: penAllowed = true,
		onpast,
		startAt = 'first',
		startFull = false,
		onleave,
		night = false,
		extra,
		offers = [],
		sharedAt = null,
		share: canShare = true,
		print: printable = true,
		popOut,
		overlay,
		follower,
		page = $bindable(1)
	}: {
		file: string;
		/** A score of the member's own, kept on this device only: where its pages and marks are. */
		local?: LocalScore;
		marks: Record<number, Stroke[]>;
		/** The recording, metronome and tuner: one button each in the toolbar. */
		tools?: { value: string; label: string }[];
		/** One tool's panel, shown beside the page where there's room (see `dock`). */
		panel?: Snippet<[tool: string]>;
		/** Off in the concert mode (#194): marks show, nothing is drawn or saved. */
		pen?: boolean;
		/** Turning past the last page (1) or before the first (-1): the next or previous piece. */
		onpast?: (step: 1 | -1) => void;
		/** Where a newly opened part starts: at its end when coming back from the next piece. */
		startAt?: 'first' | 'last';
		/** Opens in full screen (needs the tap that opened it). */
		startFull?: boolean;
		/** Called when full screen ends, by the button, Escape or the browser. */
		onleave?: () => void;
		/** Light notes on black, for a dark stage. */
		night?: boolean;
		/** More controls at the start of the toolbar. */
		extra?: Snippet;
		/** What others in the member's section offer of their notes in this part, newest first. */
		offers?: Offer[];
		/** When the member last offered their own notes here to their section. */
		sharedAt?: string | null;
		/** Off for a part not of the member's instrument: nobody in their section plays it. */
		share?: boolean;
		/** The "Drucken" button (#362); off in the concert mode. */
		print?: boolean;
		/** The page shown, e.g. for a report about it (#306). */
		page?: number;
		/** Opens the tools in a window of their own, e.g. for a second screen; returns whether it opened. */
		popOut?: () => boolean;
		/** Shown over the page, inside full screen too, e.g. the notes on a piece in the concert mode (#251). */
		overlay?: Snippet;
		/** The bar that follows the recording playing in the tools. */
		follower?: ScoreFollower;
	} = $props();

	/** The tool shown; tools once opened stay mounted (see OpenTools). */
	const toolbox = new OpenTools();
	// The next part in the same viewer may have no recording: its panel closes.
	$effect(() => {
		if (toolbox.active && !tools.some((tool) => tool.value === toolbox.active)) toolbox.close();
	});

	let score = $state<OpenScore | null>(null);
	let pages = $state(0);
	let failed = $state(false);

	/** Printing (#362): every page with the member's marks, through the system's print dialogue. */
	let printing = $state(false);
	async function print() {
		if (!score || printing) return;
		printing = true;
		try {
			// The stroke being drawn belongs on the paper too.
			pen.finish();
			const { printScore } = await import('#lib/practice/print.ts');
			await printScore(score, own.marks, (number, of) => showToast(t.practice.viewer.printing(number, of), 30_000));
			toast.message = null;
		} catch (error) {
			console.error(error);
			showError(t.practice.viewer.printFailed);
		} finally {
			printing = false;
		}
	}
	let full = $state(false);
	let root = $state<HTMLDivElement>();
	let stage = $state<HTMLDivElement>();
	let slot = $state<HTMLDivElement>();
	let stageWidth = $state(0);
	let stageHeight = $state(0);
	/** The view chosen on this device (#410), and as shown: "auto" resolved for the screen and the part. */
	let view = $state<View>(readView());
	/** The first page's own size, for choosing the view before anything is drawn. */
	let firstPage = $state<{ width: number; height: number } | null>(null);
	/** The page's area: in full screen the tools above the page and the stage share its height. */
	let areaHeight = $state(0);
	/** The page's height without the tools: in full screen, tools above the page take from the stage (see modeFor and dock). */
	const room = $derived(full && areaHeight ? areaHeight : stageHeight);
	const mode: Mode = $derived(modeFor(view, { stageWidth, stageHeight, room, page: firstPage, pages }));
	/** How the sheet fits for the tools' dock: whole, or at its width (and scrolling). */
	const fit = $derived(mode === 'width' || mode === 'half' ? 'width' : 'page');
	const spread = $derived(mode === 'spread');
	/** The pages shown now: this one, or this one and the next. */
	const showing = $derived(shownPages(mode, page, pages));
	function choose(next: View) {
		view = next;
		keepView(next);
	}
	/** The current page's size fitted to the screen, before zooming. */
	let fittedSize = $state<{ width: number; height: number } | null>(null);
	/** Shown at `zoom.level`, drawn at `zoom.drawn` once a pinch rests (see PageZoom). */
	const zoom = new PageZoom();
	/** The current page's size on screen. */
	const size = $derived(fittedSize && { width: Math.round(fittedSize.width * zoom.level), height: Math.round(fittedSize.height * zoom.level) });
	let sheet = $state<HTMLDivElement>();
	let pileBox = $state<HTMLDivElement>();
	/** The page can be scrolled: at its width, in halves, or zoomed in. */
	const scrolls = $derived(fit === 'width' || zoom.zoomed);
	/** The current page's own size, unscaled. */
	let base = $state<{ width: number; height: number } | null>(null);

	// Drawn pages, kept for the pages next to the current one, so turning is instant.
	const canvases = new PageCanvases(pdfDrawing);

	/** The part shown is closed and the next one not open yet: its pages stay on screen, but can't be drawn again. */
	let closed = false;
	/** Counts the drawings, so only the latest one is shown. */
	let shown = 0;
	$effect(() => {
		const id = file;
		let opened: OpenScore | null = null;
		let cancelled = false;
		failed = false;
		(async () => {
			try {
				const { openScore } = await import('#lib/music/score-reader.ts');
				opened = await openScore(id, local?.read);
				if (cancelled) return void opened.destroy();
				// The concert mode turns on into the next part: its pages, not the last part's.
				canvases.open(opened);
				firstPage = null;
				closed = false;
				score = opened;
				pages = opened.doc.numPages;
				page = startAt === 'last' ? pages : 1;
				// Page 1 again, but of another part: it starts at its top too.
				shownPage = 0;
				const first = await canvases.size(opened, 1);
				if (!cancelled) firstPage = first;
			} catch {
				if (!cancelled) failed = true;
			}
		})();
		return () => {
			cancelled = true;
			closed = true;
			shown++;
			opened?.destroy();
		};
	});

	/**
	 * The pages on the sheet as drawn, each with its share of the sheet's width, so the marks
	 * go where the drawing is, also while the next pages are still being drawn.
	 */
	let onSheet = $state<{ number: number; share: number }[]>([]);
	/** Back in half pages: the page before opens at its lower half. */
	let landLow = false;

	/** The sheet for these pages: its own size, its fitted size and its pages' shares. */
	async function sheetFor(current: OpenScore, numbers: number[]) {
		const { size: own, shares } = await canvases.sheet(current, numbers);
		return { own, target: fittedFor(mode, own, stageWidth, stageHeight), shares };
	}

	let shownPage = 0;
	$effect(() => {
		if (!score || !slot || !stageWidth || !stageHeight) return;
		const [current, numbers, now, scale] = [score, showing, mode, zoom.drawn];
		// E.g. the screen turned meanwhile: drawing the closed part would fail; the next one draws itself once open.
		if (closed) return;
		// Phones have little memory for canvases: only the last few (two spreads and the one shown, for two pages).
		const keep = spread ? 6 : 4;
		const token = ++shown;
		(async () => {
			try {
				const { own, target, shares } = await sheetFor(current, numbers);
				const drawn = await canvases.canvases(current, numbers, target.width * scale, shares, keep);
				if (token !== shown) return;
				const number = numbers[0];
				const turned = number !== shownPage;
				shownPage = number;
				fittedSize = target;
				base = own;
				drawn.forEach((canvas, i) => (canvas.style.width = `${shares[i] * 100}%`));
				onSheet = numbers.map((each, i) => ({ number: each, share: shares[i] }));
				slot!.replaceChildren(...drawn);
				musicShown();
				if (turned) leaf.turn();
				// A new page starts at its top (in half pages, back, at its lower half); a sharper drawing of the same page stays where it is.
				if (turned && scrolls) stage?.scrollTo({ top: landLow && now === 'half' ? stage.scrollHeight : 0, left: 0 });
				landLow = false;
				// The neighbours, ready for the next turn.
				for (const step of [1, -1]) {
					const next = turnTo(now, number, step, pages);
					if (next === null) continue;
					const others = shownPages(now, next, pages);
					const sheet = await sheetFor(current, others);
					canvases.canvases(current, others, sheet.target.width * scale, sheet.shares, keep).catch(() => {});
				}
			} catch {
				if (token === shown) failed = true;
			}
		})();
	});

	/** The other pages, as a loose pile of paper under this one (see pileFor). */
	const underneath = $derived(score && !scrolls && !spread ? pileFor(page, pages) : []);

	/** Where each page lies on the sheet, in its pixels: one, or two side by side. */
	const boxes = $derived(boxesFor(onSheet, size));

	/** The page being turned away (see PageLeaf). */
	const leaf = new PageLeaf(() => ({ sheet, slot, pile: pileBox, size, boxes, zoomed: zoom.zoomed, spread, scrolls, pages }));

	/** By `step` pages, one at a time on two pages too (#414); past the first or last, to the piece before or after. */
	function turn(step: number, past = Math.abs(step) === 1) {
		const next = turnTo(mode, page, step, pages);
		if (next !== null) {
			pen.finish();
			flushSync();
			leaf.lift(showing[0], next);
			page = next;
		} else {
			landLow = false;
			if (onpast && pages && past) onpast(step > 0 ? 1 : -1);
		}
	}

	/** With the page at its width, in halves or zoomed: down the page first, then to the next one. */
	function forward() {
		if (scrolls && stage && stage.scrollTop + stage.clientHeight < stage.scrollHeight - 4) stage.scrollBy({ top: stage.clientHeight * (mode === 'half' ? 1 : 0.85), behavior: 'smooth' });
		else turn(1);
	}
	function back() {
		if (scrolls && stage && stage.scrollTop > 4) stage.scrollBy({ top: -stage.clientHeight * (mode === 'half' ? 1 : 0.85), behavior: 'smooth' });
		else {
			landLow = mode === 'half' && !zoom.zoomed;
			turn(-1);
		}
	}

	function onkeydown(event: KeyboardEvent) {
		// While tapping lines, space is the next one too.
		if (follower?.tapping && event.key === ' ' && !(event.target as HTMLElement | null)?.closest('input, textarea, select, button:not(.next), a')) {
			event.preventDefault();
			if (!event.repeat) tapNext();
			return;
		}
		const action = pageKey({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, target: event.target as HTMLElement | null }, full);
		if (action === 'leave') return void leaveFull();
		if (action === 'forward') forward();
		else if (action === 'back') back();
		else if (action === 'first') turn(-pages, false);
		else if (action === 'last') turn(pages, false);
		else return;
		event.preventDefault();
	}

	/** Tapping the left half goes back, the right half forward; not while drawing or zoomed in. */
	function onstageclick(event: MouseEvent) {
		if (follower?.tapping && !pen.on) return tapLine(event);
		if (pen.on || zoom.zoomed || !stage) return;
		const rect = stage.getBoundingClientRect();
		if (event.clientX - rect.left < rect.width / 2) back();
		else forward();
	}

	// Full screen: the browser's where it has one (not on iPhones), else the page covers the window.
	async function enterFull() {
		full = true;
		try {
			const element = root as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }) | undefined;
			await (element?.requestFullscreen?.() ?? element?.webkitRequestFullscreen?.());
		} catch {
			// The covering layout is enough.
		}
	}
	function leaveFull() {
		full = false;
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
		onleave?.();
	}
	$effect(() => {
		if (startFull) enterFull();
	});
	$effect(() => {
		const changed = () => {
			if (!document.fullscreenElement && full) {
				full = false;
				onleave?.();
			}
		};
		document.addEventListener('fullscreenchange', changed);
		return () => document.removeEventListener('fullscreenchange', changed);
	});

	/**
	 * Zooms so the spot of the page at `fraction` (0–1 across and down) ends up under `point`
	 * on screen: by default the spot under it now, so the music under the fingers stays put.
	 */
	function zoomTo(next: number, point?: { x: number; y: number }, fraction?: { x: number; y: number }) {
		if (!stage || !sheet) return;
		const area = stage.getBoundingClientRect();
		const at = point ?? { x: area.left + area.width / 2, y: area.top + area.height / 2 };
		const spot = fraction ?? spotOn(sheet.getBoundingClientRect(), at);
		if (zoom.set(next)) flushSync();
		const by = keepUnder(sheet.getBoundingClientRect(), spot, at);
		stage.scrollLeft += by.x;
		stage.scrollTop += by.y;
	}

	// Two fingers zoom the page, not the browser's whole window (see Pinch).
	const pinch = new Pinch();
	$effect(() => {
		if (stage) return pinch.watch(stage, { sheet: () => sheet, level: () => zoom.level, zoomTo, started: () => pen.dropTouch() });
	});

	// The pen: the member's marks, saved a moment after it stops, kept in step with the server (see PageMarks).
	// svelte-ignore state_referenced_locally
	const own = new PageMarks(() => file, local?.keep);
	own.follow(() => saved);
	/** The page the pen works on: the one shown, or on two pages the one last touched. */
	let penPage = $state(1);
	$effect.pre(() => {
		penPage = showing[0];
	});
	/** The colour and tool, and the one pointer drawing (see Pen). */
	const pen = new Pen(own, () => penPage);

	// The bar that follows the recording, and tapping the lines for it (see ScoreFollower).
	$effect(() => follower?.run());
	const nextLine = $derived(follower?.next(showing[0], pages) ?? null);
	const ahead = $derived(nextLine && 'line' in nextLine ? nextLine : null);
	$effect(() => {
		if (!follower?.tapping || !score) return;
		const current = score;
		const read = async (number: number) => (await import('#lib/music/score-lines.ts')).readMusicLines(current, number);
		// The page after is read before it's needed; so is the next one with music.
		for (const number of [...showing, showing[showing.length - 1] + 1]) if (number <= pages) follower.need(number, read);
		if (nextLine && 'wait' in nextLine) follower.need(nextLine.wait, read);
	});
	/** The line under the finger begins now. */
	function tapLine(event: MouseEvent) {
		const rect = sheet?.getBoundingClientRect();
		if (!rect || event.clientY < rect.top || event.clientY > rect.bottom) return;
		const number = pageUnder(rect, event.clientX, boxes, size?.width, page);
		follower!.tapAt(number, pointOn(rect, { x: event.clientX, y: event.clientY }, boxes, size?.width, number)[1]);
	}
	function tapNext() {
		if (ahead) follower!.tap(ahead.page, ahead.line);
	}
	// Tapping needs the page: the pen goes, and so do tools that take the page's room, until it's done.
	$effect(() => {
		if (!follower?.tapping) return;
		const tool = untrack(() => {
			pen.stop();
			return dock.place === 'above' ? toolbox.active : null;
		});
		if (!tool) return;
		toolbox.close();
		return () => untrack(() => toolbox.active === null && toolbox.choose(tool));
	});
	// The music goes on to another page: it turns. Turned by hand meanwhile, it stays there until then.
	const followed = $derived(follower?.page ?? null);
	$effect(() => {
		const to = followed;
		if (to === null || !pages) return;
		// Not within the effect: turning flushes the page's changes at once.
		queueMicrotask(() => {
			if (!showing.includes(to)) turn(to - showing[0], false);
		});
	});
	// Where the page scrolls, the line that plays stays in view.
	const lineNow = $derived(follower?.line ?? null);
	$effect(() => {
		const box = lineNow && boxes.find((each) => each.number === lineNow.page);
		if (!lineNow || !box || !scrolls || !stage || !sheet) return;
		const area = stage.getBoundingClientRect();
		const top = sheet.getBoundingClientRect().top - area.top + lineNow.y0 * box.height;
		const bottom = top + (lineNow.y1 - lineNow.y0) * box.height;
		// On a small window the stage runs on below its edge.
		const height = Math.min(area.height, windowHeight - area.top);
		if (top >= 0 && bottom <= height) return;
		const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
		stage.scrollBy({ top: top - Math.max(0, Math.min(height * 0.2, height - (bottom - top))), behavior: smooth ? 'smooth' : 'auto' });
	});

	// Sharing with the section: the member's own offer, and the offers of others (see SectionOffers).
	const section = new SectionOffers(own, () => file);
	$effect.pre(() => section.reset(sharedAt, offers));
	/** The offered marks shown on these pages, to be taken over with a tap. */
	const offered = $derived(onSheet.flatMap(({ number }) => section.offered(number)));

	/**
	 * In full screen the controls float over the page, so it gets the whole height, and fade
	 * away when quiet (see FloatingBar). Not while drawing or answering an offer: those bars stay
	 * put above the page. A page narrower than the screen is tall, so it often leaves a strip
	 * free below it: where the bar fits in the free height, it stays in view and the page makes
	 * room for it, above or below.
	 */
	let controlsBox = $state<HTMLDivElement>();
	const floating = $derived(full && !pen.on && !follower?.tapping && !(penAllowed && section.offer) && !section.note);
	let controlsHeight = $state(0);
	const spare = $derived(full && size && !scrolls ? stageHeight - size.height : 0);
	const roomy = $derived(floating && controlsHeight > 0 && spare >= controlsHeight);
	const bar = new FloatingBar(() => ({ floating, roomy, focused: !!controlsBox?.querySelector(':focus-visible') }));
	function hideControls() {
		(document.activeElement as HTMLElement | null)?.blur?.();
		bar.hide();
	}
	$effect(() => {
		bar.follow();
		return () => bar.stop();
	});
	function onrootmove(event: PointerEvent) {
		if (floating && event.pointerType === 'mouse') bar.wake();
	}

	/**
	 * Where the tools go (see dockFor). Decided by the page as it is without the tools: in full
	 * screen, tools above the page make it smaller, and the smaller page mustn't then send them
	 * beside it, and back (#239).
	 */
	const dock = $derived(dockFor({ fit, stageWidth, stageHeight, room, whole: base ? fittedFor(mode, base, stageWidth, room) : size, size }));
	// The tools where the player put them (#248; see ToolSpots): apart for portrait, landscape and full screen.
	let windowWidth = $state(0);
	let windowHeight = $state(0);
	let areaWidth = $state(0);
	let dockWidth = $state(0);
	let dockHeight = $state(0);
	let areaBox = $state<HTMLDivElement>();
	const layout = $derived(`${full ? 'full' : 'page'}-${windowWidth > windowHeight ? 'landscape' : 'portrait'}`);
	const placed = new ToolSpots(() => ({ layout, areaWidth, areaHeight, dockWidth, dockHeight }));
	const spot = $derived(placed.spot);
	// On a phone: the page as tall as the screen below it, and up above the tools from the bottom (see PhoneLayout).
	const phone = new PhoneLayout();
	$effect(() => phone.watch());
	$effect(() => {
		void [controlsHeight, windowWidth, windowHeight];
		if (stage && root && !full) return phone.measure(stage, root.parentElement);
	});
	const sheetOpen = $derived(toolsSheet({ phone: phone.phone, full, open: !!toolbox.active, place: dock.place, moved: !!spot }));
	$effect(() => {
		if (sheetOpen && stage) return phone.bringUp(stage);
	});
	// Toasts and the update notice sit above the tools while they're up from the bottom (see Toast).
	$effect(() => {
		if (!sheetOpen) return;
		const root = document.documentElement;
		root.style.setProperty('--dock-height', `${dockHeight}px`);
		return () => root.style.removeProperty('--dock-height');
	});

	/** The page's left edge in the stage: centred, or moved aside for the docked tools. */
	const pageLeft = $derived(toolbox.active && !spot ? dock.page : Math.max(0, (size ? stageWidth - size.width : 0) / 2));
</script>

<svelte:window {onkeydown} bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />

<!-- In full screen the controls float over the page's top and fade away (see ScoreControls); the
     pointer handler here only wakes them. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="score practice-score" class:full class:night bind:this={root} onpointermove={onrootmove} class:tools-up={sheetOpen} style:--sheet={sheetOpen ? `${dockHeight}px` : undefined} style:--stage-top={phone.stageTop ? `${phone.stageTop}px` : undefined}>
	<ScoreControls {floating} {bar} bind:height={controlsHeight} bind:box={controlsBox}>
		<ScoreBar
			{extra}
			{showing}
			{page}
			{pages}
			canBack={showing[0] > 1 || scrolls || !!onpast}
			canForward={showing[showing.length - 1] < pages || scrolls || !!onpast}
			onback={back}
			onforward={forward}
			{mode}
			{view}
			onview={choose}
			{zoom}
			onzoom={(next) => zoomTo(next)}
			{pen}
			{penAllowed}
			{tools}
			{toolbox}
			{full}
			onfull={() => (full ? leaveFull() : enterFull())}
			{printable}
			canPrint={!!score}
			{printing}
			onprint={print}
			{bar}
			hideable={floating && !roomy}
			onhide={hideControls}
		/>
		{#if pen.on}<PenBar {pen} {own} {section} page={penPage} share={canShare} />{/if}
		{#if penAllowed}<OfferBar {section} {pen} onPage={offered.length} />{/if}
		{#if follower?.tapping}<FollowBar {follower} canNext={!!ahead} onnext={tapNext} />{/if}
		{#if section.note}<p class="share-note" role="status">{section.note}</p>{/if}
	</ScoreControls>

	<div class="area" class:docked={!!toolbox.active} bind:this={areaBox} bind:clientHeight={areaHeight} bind:clientWidth={areaWidth}>
		<!-- The tools: rendered once, so a running metronome or drone carries on when the panel moves, folds or closes. -->
		<PracticeDock {tools} {panel} {popOut} {toolbox} {placed} {dock} area={areaBox} {areaWidth} {areaHeight} bind:width={dockWidth} bind:height={dockHeight} />
		<p class="sr-only" role="status">{placed.note}</p>
		{#if overlay}{@render overlay()}{/if}

		<!-- Taps on the page turn it; the keys and pedals work anywhere on the page. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="stage" class:width={fit === 'width'} class:zoomed={zoom.zoomed} bind:this={stage} bind:clientWidth={stageWidth} bind:clientHeight={stageHeight} onpointerdown={() => follower?.press()} onclick={onstageclick}>
			{#if failed}
				<p class="msg error">{t.practice.viewer.failed}</p>
			{:else if !score}
				<p class="note">{t.viewer.loading}</p>
			{/if}
			<div
				class="pile"
				bind:this={pileBox}
				style:width={size ? `${size.width}px` : undefined}
				style:height={size ? `${size.height}px` : undefined}
				style:margin-left={size ? `${pageLeft}px` : undefined}
				style:margin-top={roomy && !bar.below ? `${controlsHeight}px` : undefined}
				hidden={!score || failed}
			>
				{#each underneath as under (under.number)}
					<div class="under" style:transform={lying(under)} style:z-index={4 - under.depth}></div>
				{/each}
				<div class="sheet" bind:this={sheet}>
					<div class="slot" bind:this={slot}></div>
					{#if size}
						{#if follower}<FollowLayer {follower} {boxes} next={ahead} />{/if}
						<MarksLayer {size} {boxes} {own} {pen} {section} bind:page={penPage} pinching={() => pinch.active} offered={offered.length} />
					{/if}
				</div>
			</div>
		</div>
	</div>
	{#if !full}<p class="hint">{t.practice.viewer.turnHint}</p>{/if}
</div>

<style>
	.score {
		--mark-graphite: #4a4a4a;
		--mark-red: #d0342c;
		--mark-blue: #1f5fd1;
		display: grid;
		/* A zoomed page scrolls inside its stage; it doesn't widen the column. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}

	.score.full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		display: flex;
		flex-direction: column;
		gap: 0;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
		background: var(--bg);
	}

	/* Night: the page inverted, light notes on black, for a dark stage. */
	.score.night.full {
		background: var(--brand-ink);
	}

	.night .pile {
		filter: invert(1) hue-rotate(180deg);
	}

	.share-note {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	/* The page's area: the stage, and the tools where there's room for them. */
	.area {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.full .area {
		flex: 1;
		min-height: 0;
	}

	.stage {
		display: block;
		height: calc(100dvh - 220px);
		min-height: 360px;
		overflow: hidden;
		user-select: none;
		-webkit-user-select: none;
	}

	/* The page as tall as the screen. */
	.full .stage {
		flex: 1;
		height: auto;
		min-height: 0;
	}

	.stage.width {
		overflow-y: auto;
	}

	/* One finger scrolls the zoomed page; two fingers are left to the zoom, not the browser's. */
	.stage {
		touch-action: pan-x pan-y;
	}

	.stage.zoomed {
		overflow: auto;
	}

	/* The page and the loose pile of paper under it (see pileFor); the page keeps exactly the size it was fitted to. */
	/* Its own layers: the sheets' z-indexes stay inside it, under the floating bar. */
	.pile {
		position: relative;
		isolation: isolate;
		--paper: #fff;
		--paper-under: #f7f5ef;
		--paper-edge: rgba(40, 30, 10, 0.16);
	}

	.sheet {
		position: relative;
		z-index: 5;
		width: 100%;
		height: 100%;
		background: var(--paper);
		box-shadow: 0 0 0 1px var(--paper-edge), 0 2px 6px rgba(40, 30, 10, 0.08), 0 10px 24px -10px rgba(40, 30, 10, 0.22);
	}

	.under {
		position: absolute;
		inset: 0;
		background: var(--paper-under);
		box-shadow: 0 0 0 1px var(--paper-edge), 0 1px 3px rgba(40, 30, 10, 0.1);
		transition: transform 320ms cubic-bezier(0.33, 0, 0.25, 1);
		pointer-events: none;
	}

	/* A page on its way to or from the back of the pile (see PageLeaf). */
	.pile :global(.leaf) {
		position: absolute;
		inset: 0;
		z-index: 6;
		background: var(--paper);
		box-shadow: 0 0 0 1px var(--paper-edge), 0 14px 32px -8px rgba(40, 30, 10, 0.3);
		pointer-events: none;
		will-change: transform;
	}

	.pile :global(.leaf canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}

	@media (prefers-reduced-motion: reduce) {
		.under {
			transition: none;
		}
	}

	/* Stretched while a pinch is under way, until the page is drawn at the new size. */
	/* One page, or two side by side, each at its share of the sheet (set as it's shown). */
	.slot {
		display: flex;
	}

	.slot :global(canvas) {
		display: block;
		flex: none;
		height: auto;
	}

	.note {
		color: var(--text-muted);
	}

	.hint {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	@media (max-width: 560px) {
		.score:not(.full) .stage {
			height: calc(100dvh - var(--stage-top, 190px) - var(--space-2));
			min-height: 180px;
		}

		/* The tools open: the page right above them, scrolled to the top of the screen. */
		.score.tools-up {
			padding-bottom: var(--sheet);
		}

		/* Under the app's header, which stays at the top of the screen. */
		.score.tools-up .stage {
			height: calc(100dvh - var(--header-height) - var(--sheet) - var(--space-2));
			scroll-margin-top: var(--header-height);
		}
	}
</style>
