import type { Species, TreeStage } from '#lib/practice/practice.ts';

/** Each kind of fruit tree, and its fruit after "mit". */
const deSpecies: Record<Species, { tree: string; fruit: string }> = {
	apple: { tree: 'Apfelbaum', fruit: 'Äpfeln' },
	cherry: { tree: 'Kirschbaum', fruit: 'Kirschen' },
	pear: { tree: 'Birnbaum', fruit: 'Birnen' },
	plum: { tree: 'Pflaumenbaum', fruit: 'Pflaumen' },
	quince: { tree: 'Quittenbaum', fruit: 'Quitten' },
	walnut: { tree: 'Walnussbaum', fruit: 'Walnüssen' }
};

/** The practice tree on /profil and /ueben: its stages, the fruit trees and the grove. Only those pages load these. */
export const practiceTree = {
	title: 'Dein Übebaum',
	/** The stage's name: each early stage in three steps, then the fruit tree with its rings. */
	name: (stage: TreeStage) => {
		const tree = deSpecies[stage.species];
		if (stage.kind !== 'tree') {
			const base = { seed: ['Samen', 'Quellender Samen', 'Keimender Samen'], seedling: ['Setzling', 'Setzling mit vier Blättern', 'Kräftiger Setzling'], sapling: ['Kleiner Baum', 'Kleiner Baum mit Ästen', 'Junger Baum'] }[stage.kind][stage.step];
			return stage.grove ? `${base} · ${tree.tree}` : base;
		}
		const name = stage.complete ? `Prächtiger ${tree.tree}` : stage.crown === 'fruit' ? `${tree.tree} mit ${tree.fruit}` : stage.crown === 'blossoms' ? `Blühender ${tree.tree}` : tree.tree;
		return stage.age === 1 ? name : `${name}, ${stage.age} Jahresringe`;
	},
	/** A line about the stage, under its name. */
	about: (stage: TreeStage) => {
		if (stage.kind === 'seed') return ['Liegt in der Erde und wartet auf die ersten Töne.', 'Jede Übestunde ist ein Schluck Wasser: der Samen quillt auf.', 'Ein erster Trieb sucht den Weg nach oben.'][stage.step];
		if (stage.kind === 'seedling') return ['Zwei Blätter, noch ganz zart. Dranbleiben!', 'Neue Blätter, und die Wurzeln greifen fester.', 'Steht schon gerade, wie eine gute Haltung beim Spielen.'][stage.step];
		if (stage.kind === 'sapling') return ['Der erste richtige Stamm.', 'Die ersten Äste wachsen zur Seite.', 'Fast ein richtiger Baum, nur noch etwas Geduld.'][stage.step];
		if (stage.complete) return 'Vollendet. Mit der nächsten Stufe zieht er in deinen Hain, und ein neuer Samen kommt in die Erde.';
		if (stage.crown === 'fruit') return 'Erntezeit: Die Arbeit trägt Früchte.';
		if (stage.crown === 'blossoms') return 'Er blüht! Bald kommen die ersten Früchte.';
		return 'Jeder Jahresring steht für 20 Stunden Üben.';
	},
	/** The complete trees so far. */
	grove: (count: number) => (count === 1 ? 'Dein Hain: 1 vollendeter Baum' : `Dein Hain: ${count} vollendete Bäume`),
	all: (duration: string) => `Insgesamt ${duration} geübt`,
	next: (duration: string, stage: string) => `Noch ${duration} bis zur nächsten Stufe: ${stage}`,
	hint: 'Jeder Baum fängt als Samen an, und die Stunden zählen ab da: Nach 10 Stunden wird er ein Setzling, nach 25 ein kleiner Baum, nach 45 ein Obstbaum. Der bekommt alle 20 Stunden einen Jahresring, blüht ab 5 Ringen und trägt ab 9 Früchte. Mit dem 12. Ring, nach 265 Stunden, ist er vollendet; 20 Stunden später zieht er in deinen Hain um, und der nächste Obstbaum wächst heran. Die Sorten kommen der Reihe nach: Apfel, Kirsche, Birne, Pflaume, Quitte, Walnuss, dann wieder Apfel.'
};
