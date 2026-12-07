import type { Species, TreeStage } from '#lib/practice/practice.ts';

/** Each kind of fruit tree, its blossom, and its fruit after "mit". */
const deSpecies: Record<Species, { tree: string; blossom: string; fruit: string }> = {
	apple: { tree: 'Apfelbaum', blossom: 'Apfelblüte', fruit: 'Äpfeln' },
	cherry: { tree: 'Kirschbaum', blossom: 'Kirschblüte', fruit: 'Kirschen' },
	pear: { tree: 'Birnbaum', blossom: 'Birnenblüte', fruit: 'Birnen' },
	plum: { tree: 'Pflaumenbaum', blossom: 'Pflaumenblüte', fruit: 'Pflaumen' },
	quince: { tree: 'Quittenbaum', blossom: 'Quittenblüte', fruit: 'Quitten' },
	walnut: { tree: 'Walnussbaum', blossom: 'Walnussblüte', fruit: 'Walnüssen' }
};

/** The practice tree on /profil and /ueben: its stages, the fruit trees and the grove. Only those pages load these. */
export const practiceTree = {
	title: 'Dein Übebaum',
	/** The stage's name: each early stage in three steps, then the fruit tree's milestones. */
	name: (stage: TreeStage) => {
		const tree = deSpecies[stage.species];
		if (stage.kind !== 'tree') {
			const base = { seed: ['Samen', 'Quellender Samen', 'Keimender Samen'], seedling: ['Setzling', 'Setzling mit vier Blättern', 'Kräftiger Setzling'], sapling: ['Kleiner Baum', 'Kleiner Baum mit Ästen', 'Junger Baum'] }[stage.kind][stage.step];
			return stage.grove ? `${base} · ${tree.tree}` : base;
		}
		if (stage.complete) return `Prächtiger ${tree.tree}`;
		return {
			leaves: stage.age === 1 ? `Junger ${tree.tree}` : tree.tree,
			buds: `${tree.tree} mit Knospen`,
			blossom: `Erste ${tree.blossom}`,
			blossoms: `Blühender ${tree.tree}`,
			bloom: `${tree.tree} in voller Blüte`,
			fruitlet: `${tree.tree} mit ersten ${tree.fruit}`,
			fruit: `${tree.tree} mit wachsenden ${tree.fruit}`,
			ripe: `${tree.tree} mit reifen ${tree.fruit}`
		}[stage.crown];
	},
	/** A line about the stage, under its name. */
	about: (stage: TreeStage) => {
		if (stage.kind === 'seed') return ['Liegt in der Erde und wartet auf die ersten Töne.', 'Jede Übestunde ist ein Schluck Wasser: der Samen quillt auf.', 'Ein erster Trieb sucht den Weg nach oben.'][stage.step];
		if (stage.kind === 'seedling') return ['Zwei Blätter, noch ganz zart. Dranbleiben!', 'Neue Blätter, und die Wurzeln greifen fester.', 'Steht schon gerade, wie eine gute Haltung beim Spielen.'][stage.step];
		if (stage.kind === 'sapling') return ['Der erste richtige Stamm.', 'Die ersten Äste wachsen zur Seite.', 'Fast ein richtiger Baum, nur noch etwas Geduld.'][stage.step];
		if (stage.complete) return 'Vollendet. Mit der nächsten Stufe zieht er in deinen Hain, und ein neuer Samen kommt in die Erde.';
		return {
			leaves: stage.age === 1 ? 'Ein richtiger Obstbaum! Jetzt wächst die Krone.' : 'Die Krone wird dichter, die Wurzeln reichen tief.',
			buds: 'Die ersten Knospen. Da kommt etwas!',
			blossom: 'Die erste Blüte ist aufgegangen.',
			blossoms: 'Immer mehr Blüten öffnen sich.',
			bloom: 'In voller Blüte: Die Bienen sind schon unterwegs.',
			fruitlet: 'Die ersten kleinen Früchte, noch ganz grün.',
			fruit: 'Die Früchte wachsen und bekommen Farbe.',
			ripe: 'Erntezeit: Die Arbeit trägt Früchte.'
		}[stage.crown];
	},
	/** The complete trees so far. */
	grove: (count: number) => (count === 1 ? 'Dein Hain: 1 vollendeter Baum' : `Dein Hain: ${count} vollendete Bäume`),
	all: (duration: string) => `Insgesamt ${duration} geübt`,
	next: (duration: string, stage: string) => `Noch ${duration} bis zur nächsten Stufe: ${stage}`,
	hint: 'Jeder Baum fängt als Samen an und wird Setzling, kleiner Baum und Obstbaum. Der bekommt Knospen, blüht, trägt erste Früchte, und wenn sie reif sind, ist er vollendet: Er zieht in deinen Hain um, und der nächste Obstbaum wächst heran. Der erste Baum braucht 50 Stunden Üben, jeder weitere etwas mehr, aber nie mehr als 100. Die Sorten kommen der Reihe nach: Apfel, Kirsche, Birne, Pflaume, Quitte, Walnuss, dann wieder Apfel.'
};
