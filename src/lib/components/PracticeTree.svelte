<script lang="ts">
	import { FULL_GROWN_AGE, speciesOf, type Species, type TreeStage } from '#lib/practice/practice.ts';

	/**
	 * The practice tree: a seed in the soil, a seedling, a small tree, each in three steps, then a
	 * fruit tree whose trunk and crown grow a little with every further stage, with its milestones:
	 * buds, the first blossom, full bloom, the first small fruit, ripe fruit, and fallen fruit once
	 * it is complete, coloured by the kind of fruit tree. Trees
	 * already complete stand small behind it, as the member's grove. Drawn on a 200 × 160 grid,
	 * in the theme's colours.
	 */
	let { stage }: { stage: TreeStage } = $props();

	const GROUND = 140;
	/** 0 for the first big tree, approaching 1 for an old one. */
	const growth = $derived(Math.min(1, stage.age > 0 ? (stage.age - 1) / (FULL_GROWN_AGE - 1) : 0));
	const trunk = $derived({ width: 8 + growth * 10, height: 46 + growth * 22 });
	const crown = $derived(30 + growth * 16);
	/** The crown's leaf clusters around its centre, more of them on an older tree. */
	const clusters = $derived.by(() => {
		const top = GROUND - trunk.height - crown * 0.55;
		const count = 5 + Math.min(4, Math.floor((stage.age - 1) / 2));
		return Array.from({ length: count }, (_, i) => {
			const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
			return { x: 100 + Math.cos(angle) * crown * 0.62, y: top + Math.sin(angle) * crown * 0.48, r: crown * 0.5 };
		});
	});
	/** Blossom and fruit colours of each kind of fruit tree. */
	const COLOURS: Record<Species, { blossom: string; fruit: string }> = {
		apple: { blossom: '#f6d3da', fruit: '#c8312b' },
		cherry: { blossom: '#f3a3bf', fruit: '#8e1b2e' },
		pear: { blossom: '#f4f1e4', fruit: '#c4bd3a' },
		plum: { blossom: '#efebe3', fruit: '#5b2a6e' },
		quince: { blossom: '#f7cdd5', fruit: '#e0b11f' },
		walnut: { blossom: '#b8c477', fruit: '#6b8a3a' }
	};
	const colours = $derived(COLOURS[stage.species]);
	/** Complete trees in the background, at most six of them, the first ones nearest the middle. */
	const SPOTS = [
		{ x: 42, y: GROUND - 4 },
		{ x: 158, y: GROUND - 4 },
		{ x: 22, y: GROUND - 1 },
		{ x: 178, y: GROUND - 1 },
		{ x: 62, y: GROUND - 8 },
		{ x: 138, y: GROUND - 8 }
	];
	const grove = $derived(SPOTS.slice(0, stage.grove).map((spot, i) => ({ ...spot, fruit: COLOURS[speciesOf(i)].fruit })));
	/** Complete trees beyond the six drawn, counted beside the grove so the picture keeps up. */
	const moreTrees = $derived(Math.max(0, stage.grove - SPOTS.length));
	/** Spots for buds, blossoms or fruit: a few on each leaf cluster, fixed so they don't move between visits. */
	const spots = $derived(
		clusters.flatMap((cluster, i) =>
			[0.9, 2.6, 4.4].map((angle, j) => ({
				x: cluster.x + Math.cos(angle + i) * cluster.r * 0.55,
				y: cluster.y + Math.sin(angle + i) * cluster.r * 0.55,
				key: `${i}-${j}`
			}))
		)
	);
	/** What sits on the spots at each milestone: how many of them, how big and in which colour. */
	const dots = $derived.by(() => {
		const unripe = `color-mix(in oklab, ${colours.fruit} 35%, #7dae3c)`;
		const half = `color-mix(in oklab, ${colours.fruit} 70%, #7dae3c)`;
		const every = (n: number) => spots.filter((_, i) => i % n === 0);
		switch (stage.crown) {
			case 'buds':
				return every(3).map((spot) => ({ ...spot, r: 1.8, fill: `color-mix(in oklab, ${colours.blossom} 60%, #8a5a6a)` }));
			case 'blossoms':
				return every(2).map((spot) => ({ ...spot, r: 2.6, fill: colours.blossom }));
			case 'bloom':
				return spots.map((spot) => ({ ...spot, r: 3, fill: colours.blossom }));
			case 'fruitlet':
				return [
					...every(4).map((spot) => ({ ...spot, r: 2.2, fill: unripe })),
					...spots.filter((_, i) => i % 4 === 2).map((spot) => ({ ...spot, r: 2.4, fill: colours.blossom }))
				];
			case 'fruit':
				return every(2).map((spot) => ({ ...spot, r: 3, fill: half }));
			case 'ripe':
				return spots.map((spot) => ({ ...spot, r: 3.6, fill: colours.fruit }));
			default:
				return [];
		}
	});
	/** The very first blossom, open on the crown: five petals around a yellow heart. */
	const firstBlossom = $derived(spots.length ? spots[Math.min(4, spots.length - 1)] : null);
</script>

<svg viewBox="0 0 200 160" role="img" aria-hidden="true" class="tree">
	<ellipse class="soil" cx="100" cy={GROUND + 4} rx={stage.grove ? 92 : 70} ry="9" />
	{#each grove as tree, i (i)}
		<g class="grove">
			<path class="bark" d="M{tree.x - 2} {tree.y} L{tree.x - 1.5} {tree.y - 16} L{tree.x + 1.5} {tree.y - 16} L{tree.x + 2} {tree.y}Z" />
			<circle class="leaf" cx={tree.x} cy={tree.y - 24} r="11" />
			<circle class="leaf light" cx={tree.x + 4} cy={tree.y - 27} r="6" />
			{#each [-5, 2, 6] as dx, j (j)}<circle cx={tree.x + dx} cy={tree.y - 22 - (j % 2) * 6} r="1.8" fill={tree.fruit} />{/each}
		</g>
	{/each}
	{#if moreTrees}<text class="more" x="196" y={GROUND + 16} text-anchor="end">+{moreTrees}</text>{/if}

	{#if stage.kind === 'seed'}
		{@const size = 1 + stage.step * 0.15}
		<ellipse class="seed" cx="100" cy={GROUND - 3} rx={9 * size} ry={6 * size} transform="rotate(-18 100 {GROUND - 3})" />
		{#if stage.step >= 1}<path class="root" d="M97 {GROUND + 2} q-2 5 -7 7" />{/if}
		{#if stage.step >= 2}<path class="sprout" d="M101 {GROUND - 8} q3 -6 8 -7" />{/if}
	{:else if stage.kind === 'seedling'}
		{@const lift = stage.step === 2 ? 10 : 0}
		<path class="stem" d="M100 {GROUND} C100 {GROUND - 14} 98 {GROUND - 26 - lift} 100 {GROUND - 38 - lift}" />
		{#if stage.step >= 1}
			<path class="leaf light" d="M100 {GROUND - 14} C92 {GROUND - 24} 82 {GROUND - 22} 80 {GROUND - 16} C88 {GROUND - 11} 95 {GROUND - 11} 100 {GROUND - 14}Z" />
			<path class="leaf" d="M100 {GROUND - 18} C107 {GROUND - 29} 118 {GROUND - 28} 121 {GROUND - 22} C113 {GROUND - 16} 105 {GROUND - 15} 100 {GROUND - 18}Z" />
		{/if}
		<g transform="translate(0 {-lift})">
			<path class="leaf" d="M100 {GROUND - 30} C88 {GROUND - 44} 72 {GROUND - 40} 70 {GROUND - 30} C82 {GROUND - 24} 94 {GROUND - 24} 100 {GROUND - 30}Z" />
			<path class="leaf light" d="M100 {GROUND - 36} C110 {GROUND - 54} 128 {GROUND - 52} 132 {GROUND - 42} C120 {GROUND - 34} 106 {GROUND - 32} 100 {GROUND - 36}Z" />
		</g>
	{:else if stage.kind === 'sapling'}
		{@const big = 1 + stage.step * 0.12}
		<path class="bark" d="M{97 - stage.step} {GROUND} L98 {GROUND - 50} L102 {GROUND - 50} L{103 + stage.step} {GROUND}Z" />
		<path class="stem" d="M100 {GROUND - 34} l-12 -12 M100 {GROUND - 42} l10 -10" />
		{#if stage.step >= 1}
			<path class="stem" d="M100 {GROUND - 24} l-18 -8 M100 {GROUND - 30} l18 -6" />
			<circle class="leaf" cx="80" cy={GROUND - 34} r={9 * big} />
			<circle class="leaf light" cx="120" cy={GROUND - 38} r={9 * big} />
		{/if}
		<circle class="leaf" cx="100" cy={GROUND - 66} r={22 * big} />
		<circle class="leaf light" cx="88" cy={GROUND - 58} r={13 * big} />
		<circle class="leaf light" cx="113" cy={GROUND - 72} r={11 * big} />
	{:else}
		<path
			class="bark"
			d="M{100 - trunk.width / 2 - 4} {GROUND} Q{100 - trunk.width / 2} {GROUND - 10} {100 - trunk.width / 2 + 1} {GROUND - trunk.height} L{100 + trunk.width / 2 - 1} {GROUND - trunk.height} Q{100 + trunk.width / 2} {GROUND - 10} {100 + trunk.width / 2 + 4} {GROUND}Z"
		/>
		{#each clusters as cluster, i (i)}
			<circle class="leaf" class:light={i % 2 === 1} cx={cluster.x} cy={cluster.y} r={cluster.r} />
		{/each}
		<circle class="leaf light" cx="100" cy={GROUND - trunk.height - crown * 0.55} r={crown * 0.55} />
		{#each dots as dot (dot.key)}
			<circle cx={dot.x} cy={dot.y} r={dot.r} fill={dot.fill} />
		{/each}
		{#if stage.crown === 'blossom' && firstBlossom}
			<g class="first-blossom">
				{#each [0, 1, 2, 3, 4] as petal (petal)}
					{@const angle = (petal / 5) * Math.PI * 2 - Math.PI / 2}
					<circle cx={firstBlossom.x + Math.cos(angle) * 3} cy={firstBlossom.y + Math.sin(angle) * 3} r="2.6" fill={colours.blossom} />
				{/each}
				<circle cx={firstBlossom.x} cy={firstBlossom.y} r="1.6" fill="#e8c547" />
			</g>
		{/if}
		{#if stage.complete}
			{#each [-24, 19, 31] as dx, i (i)}<circle cx={100 + dx} cy={GROUND + 1 + (i % 2)} r="3.4" fill={colours.fruit} />{/each}
		{/if}
	{/if}
</svg>

<style>
	.tree {
		display: block;
		width: 100%;
		max-width: 220px;
		height: auto;
		overflow: visible;
	}

	.soil {
		fill: color-mix(in oklab, var(--warn) 30%, var(--surface));
	}

	.seed {
		fill: oklch(from var(--warn) calc(l - 0.12) c h);
	}

	.sprout,
	.root,
	.stem {
		fill: none;
		stroke: var(--ok);
		stroke-width: 3;
		stroke-linecap: round;
	}

	.bark {
		fill: oklch(from var(--warn) calc(l - 0.2) calc(c * 0.7) h);
	}

	.leaf {
		fill: var(--ok);
	}

	.leaf.light {
		fill: oklch(from var(--ok) calc(l + 0.1) calc(c * 0.8) h);
	}

	.root {
		stroke: oklch(from var(--warn) calc(l - 0.12) c h);
		stroke-width: 2;
	}

	.grove {
		opacity: 0.75;
	}

	.more {
		fill: var(--text-muted);
		font: 600 10px var(--font);
	}

	.first-blossom {
		filter: drop-shadow(0 0 1.5px color-mix(in oklab, var(--surface) 90%, transparent));
	}
</style>
