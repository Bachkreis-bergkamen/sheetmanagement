<script lang="ts">
	import { arch, fitSize, titleLines, WIDTH } from '#lib/print/arch.ts';

	/** A concert's title in script on an arch, as the page's heading (src/lib/print/arch.ts). */
	let { title }: { title: string } = $props();
	const id = $props.id();
	const lines = $derived(titleLines(title));
	/** Known once the font is there; until then arch() estimates it. */
	let size = $state<number>();
	const shape = $derived(arch(lines, size));

	const measure = (svg: SVGSVGElement) => {
		const texts = [...svg.querySelectorAll('text')];
		const current = lines;
		let gone = false;
		size = undefined;
		void document.fonts.load("100px 'Great Vibes'", title).then(() => {
			if (gone || !current.length) return;
			const at = parseFloat(getComputedStyle(texts[0]).fontSize);
			const width = Math.max(...texts.map((text) => text.getComputedTextLength()));
			if (width && at) size = fitSize(width, at);
		});
		return () => (gone = true);
	};
</script>

<h1>
	<span class="sr-only">{title}</span>
	{#key title}
		<svg viewBox="0 0 {WIDTH} {shape.height}" aria-hidden="true" {@attach measure}>
			{#each lines as line, i (i)}
				<path id="{id}-{i}" class="arc" d={shape.arcs[i]} />
				<text style:font-size="{shape.size}px"><textPath href="#{id}-{i}" startOffset="50%">{line}</textPath></text>
			{/each}
			<path class="rule" d={shape.rule} />
		</svg>
	{/key}
</h1>

<style>
	h1 {
		margin: 0;
		font-weight: 400;
	}

	svg {
		display: block;
		width: 100%;
		overflow: visible;
	}

	text {
		fill: currentColor;
		font-family: var(--font-script);
		text-anchor: middle;
	}

	.arc {
		fill: none;
	}

	.rule {
		fill: none;
		stroke: currentColor;
		stroke-width: 4;
		stroke-linecap: round;
	}
</style>
