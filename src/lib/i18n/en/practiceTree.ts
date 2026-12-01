import type { Species, TreeStage } from '#lib/practice/practice.ts';
import type { Texts } from '../types.ts';

/** Each kind of fruit tree, and its fruit after "with". */
const enSpecies: Record<Species, { tree: string; fruit: string }> = {
	apple: { tree: 'Apple tree', fruit: 'apples' },
	cherry: { tree: 'Cherry tree', fruit: 'cherries' },
	pear: { tree: 'Pear tree', fruit: 'pears' },
	plum: { tree: 'Plum tree', fruit: 'plums' },
	quince: { tree: 'Quince tree', fruit: 'quinces' },
	walnut: { tree: 'Walnut tree', fruit: 'walnuts' }
};

/** The practice tree on /profil and /ueben: its stages, the fruit trees and the grove. Only those pages load these. */
export const practiceTree: Texts['practiceTree'] = {
	title: 'Your practice tree',
	/** The stage's name: each early stage in three steps, then the fruit tree with its rings. */
	name: (stage: TreeStage) => {
		const tree = enSpecies[stage.species];
		if (stage.kind !== 'tree') {
			const base = { seed: ['Seed', 'Swelling seed', 'Sprouting seed'], seedling: ['Seedling', 'Seedling with four leaves', 'Sturdy seedling'], sapling: ['Small tree', 'Small tree with branches', 'Young tree'] }[stage.kind][stage.step];
			return stage.grove ? `${base} · ${tree.tree}` : base;
		}
		const name =
			stage.complete ? `Splendid ${tree.tree.toLowerCase()}` : stage.crown === 'fruit' ? `${tree.tree} with ${tree.fruit}` : stage.crown === 'blossoms' ? `Blossoming ${tree.tree.toLowerCase()}` : tree.tree;
		return stage.age === 1 ? name : `${name}, ${stage.age} rings`;
	},
	/** A line about the stage, under its name. */
	about: (stage: TreeStage) => {
		if (stage.kind === 'seed') return ['Lying in the soil, waiting for the first notes.', 'Every hour of practice is a sip of water: the seed swells.', 'A first shoot is finding its way up.'][stage.step];
		if (stage.kind === 'seedling') return ['Two leaves, still very tender. Keep at it!', 'New leaves, and the roots take hold.', 'Standing up straight, like good posture when playing.'][stage.step];
		if (stage.kind === 'sapling') return ['The first real trunk.', 'The first branches reach out.', 'Almost a real tree, just a little more patience.'][stage.step];
		if (stage.complete) return 'Complete. With the next stage it moves into your grove, and a new seed goes into the soil.';
		if (stage.crown === 'fruit') return 'Harvest time: the work bears fruit.';
		if (stage.crown === 'blossoms') return 'It’s blossoming! The first fruit is on its way.';
		return 'Every ring stands for 20 hours of practice.';
	},
	/** The complete trees so far. */
	grove: (count: number) => (count === 1 ? 'Your grove: 1 complete tree' : `Your grove: ${count} complete trees`),
	all: (duration: string) => `${duration} practised in all`,
	next: (duration: string, stage: string) => `${duration} to the next stage: ${stage}`,
	hint: 'Every tree starts as a seed, and the hours count from there: after 10 hours it becomes a seedling, after 25 a small tree, after 45 a fruit tree. That gains a ring every 20 hours, blossoms from 5 rings and bears fruit from 9. With its 12th ring, after 265 hours, it is complete; 20 hours later it moves into your grove and the next fruit tree grows. The kinds come in turn: apple, cherry, pear, plum, quince, walnut, then apple again.'
};
