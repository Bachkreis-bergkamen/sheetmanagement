import type { Species, TreeStage } from '#lib/practice/practice.ts';
import type { Texts } from '../types.ts';

/** Each kind of fruit tree, its blossom, and its fruit after "with". */
const enSpecies: Record<Species, { tree: string; blossom: string; fruit: string }> = {
	apple: { tree: 'Apple tree', blossom: 'apple blossom', fruit: 'apples' },
	cherry: { tree: 'Cherry tree', blossom: 'cherry blossom', fruit: 'cherries' },
	pear: { tree: 'Pear tree', blossom: 'pear blossom', fruit: 'pears' },
	plum: { tree: 'Plum tree', blossom: 'plum blossom', fruit: 'plums' },
	quince: { tree: 'Quince tree', blossom: 'quince blossom', fruit: 'quinces' },
	walnut: { tree: 'Walnut tree', blossom: 'walnut blossom', fruit: 'walnuts' }
};

/** The practice tree on /profil and /ueben: its stages, the fruit trees and the grove. Only those pages load these. */
export const practiceTree: Texts['practiceTree'] = {
	title: 'Your practice tree',
	/** The stage's name: each early stage in three steps, then the fruit tree's milestones. */
	name: (stage: TreeStage) => {
		const tree = enSpecies[stage.species];
		if (stage.kind !== 'tree') {
			const base = { seed: ['Seed', 'Swelling seed', 'Sprouting seed'], seedling: ['Seedling', 'Seedling with four leaves', 'Sturdy seedling'], sapling: ['Small tree', 'Small tree with branches', 'Young tree'] }[stage.kind][stage.step];
			return stage.grove ? `${base} · ${tree.tree}` : base;
		}
		const lower = tree.tree.toLowerCase();
		if (stage.complete) return `Splendid ${lower}`;
		return {
			leaves: stage.age === 1 ? `Young ${lower}` : tree.tree,
			buds: `${tree.tree} in bud`,
			blossom: `First ${tree.blossom}`,
			blossoms: `Blossoming ${lower}`,
			bloom: `${tree.tree} in full bloom`,
			fruitlet: `${tree.tree} with its first ${tree.fruit}`,
			fruit: `${tree.tree} with growing ${tree.fruit}`,
			ripe: `${tree.tree} with ripe ${tree.fruit}`
		}[stage.crown];
	},
	/** A line about the stage, under its name. */
	about: (stage: TreeStage) => {
		if (stage.kind === 'seed') return ['Lying in the soil, waiting for the first notes.', 'Every hour of practice is a sip of water: the seed swells.', 'A first shoot is finding its way up.'][stage.step];
		if (stage.kind === 'seedling') return ['Two leaves, still very tender. Keep at it!', 'New leaves, and the roots take hold.', 'Standing up straight, like good posture when playing.'][stage.step];
		if (stage.kind === 'sapling') return ['The first real trunk.', 'The first branches reach out.', 'Almost a real tree, just a little more patience.'][stage.step];
		if (stage.complete) return 'Complete. With the next stage it moves into your grove, and a new seed goes into the soil.';
		return {
			leaves: stage.age === 1 ? 'A real fruit tree! Now the crown grows.' : 'The crown fills out, the roots reach deep.',
			buds: 'The first buds. Something’s coming!',
			blossom: 'The first blossom has opened.',
			blossoms: 'More and more blossoms are opening.',
			bloom: 'In full bloom: the bees are already on their way.',
			fruitlet: 'The first small fruit, still green.',
			fruit: 'The fruit is growing and taking on colour.',
			ripe: 'Harvest time: the work bears fruit.'
		}[stage.crown];
	},
	/** The complete trees so far. */
	grove: (count: number) => (count === 1 ? 'Your grove: 1 complete tree' : `Your grove: ${count} complete trees`),
	all: (duration: string) => `${duration} practised in all`,
	next: (duration: string, stage: string) => `${duration} to the next stage: ${stage}`,
	hint: 'Every tree starts as a seed and becomes a seedling, a small tree and a fruit tree. That buds, blossoms and bears its first fruit, and once the fruit is ripe it is complete: it moves into your grove and the next fruit tree grows. The first tree takes 50 hours of practice, each further one a little longer, but never more than 100. The kinds come in turn: apple, cherry, pear, plum, quince, walnut, then apple again.'
};
