/**
 * Where a score names its instruments (#249), from the words of a page and their places: printed
 * text and recognised text alike. Editions do it in two ways, and both need the layout, not only
 * the words:
 *
 * - School editions list the parts on the cover, in columns, each with the number of copies in
 *   the set: "2 Oboe", "8 1st Violin". The first number isn't a part number.
 * - The first page of music names each staff at the left, often with the numbers beside the name
 *   on lines of their own: "Flutes", with "I" above and "II" below.
 */

/** A word and its box, y growing downwards, in the page's own unit. */
export interface Word {
	text: string;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	/** How sure text recognition is of it, 0 to 100; left out for printed text. */
	confidence?: number;
}

export interface ScorePage {
	width: number;
	height: number;
	words: Word[];
}

export interface ScoreNames {
	/** The list of parts on the cover, or the names beside the staves. */
	kind: 'list' | 'staves';
	/** One name per part or staff, ready for the Besetzung: "1st Violin", "Flutes I & II". */
	labels: string[];
}

/** The instruments a text names, empty for any other text. */
export type NamedInstruments = (text: string) => string[];

/** Words of one line that stand together: a column's entry, a staff's name. */
interface Cell extends Word {
	height: number;
}

const middle = (box: Word) => (box.y0 + box.y1) / 2;
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/** The page's words as cells, top to bottom and left to right. A gap wider than about two letters starts a new cell. */
export function toCells(page: ScorePage): Cell[] {
	const lines: { y: number; height: number; words: Word[] }[] = [];
	const words = page.words
		.filter((word) => /[\p{L}\d|]/u.test(word.text) && word.y1 - word.y0 < page.height * 0.05)
		.sort((a, b) => middle(a) - middle(b));
	for (const word of words) {
		const height = word.y1 - word.y0;
		const line = lines.slice(-6).find((each) => Math.abs(each.y - middle(word)) < Math.max(each.height, height) * 0.45);
		if (line) {
			line.words.push(word);
			line.height = Math.max(line.height, height);
		} else lines.push({ y: middle(word), height, words: [word] });
	}
	return lines.flatMap(({ height, words }) => {
		const cells: Cell[] = [];
		for (const word of words.sort((a, b) => a.x0 - b.x0)) {
			const last = cells.at(-1);
			if (last && word.x0 - last.x1 < height * 1.5) {
				last.text += ` ${word.text}`;
				last.x1 = Math.max(last.x1, word.x1);
				last.y0 = Math.min(last.y0, word.y0);
				last.y1 = Math.max(last.y1, word.y1);
			} else cells.push({ ...word, height });
		}
		return cells;
	});
}

/**
 * The copies in the set before a name: "8 1st Violin", also "1-Flute 2". Text recognition reads a 1
 * as I, l or |, and sees a speck before it as a quote or bracket.
 */
const COPIES = /^["'“”([]*(?:\d{1,2}(?!\d|st|nd|rd|th)|[Il|](?![\p{L}|]))\s*[-–.~+]*\s*(?=\p{L}|\d)/iu;
/** A list on the cover has at least this many counted parts; fewer is a sentence with a number in it. */
const LIST_MIN = 5;
/** Without the numbers, which text recognition often misses, it takes this many names close below each other. */
const NAMES_MIN = 8;
/** Lines of a list are closer than this many letter heights; staves keep their names further apart. */
const LINES_APART = 2.6;

const openBracket = (text: string) => text.lastIndexOf('(') > text.lastIndexOf(')');

/** Cells with a number in a column of its own joined to the name after it, further away than a space. */
function withCopies(cells: Cell[]): Cell[] {
	const joined: Cell[] = [];
	for (const cell of cells) {
		const last = joined.at(-1);
		if (last && /^(?:\d{1,2}|[Il|])$/.test(last.text) && Math.abs(middle(last) - middle(cell)) < cell.height && cell.x0 > last.x1 && cell.x0 - last.x1 < cell.height * 4)
			joined[joined.length - 1] = { ...cell, text: `${last.text} ${cell.text}`, x0: last.x0 };
		else joined.push(cell);
	}
	return joined;
}

const isCounted = (cell: Cell, named: NamedInstruments) => COPIES.test(cell.text) && named(cell.text.replace(COPIES, '')).length > 0;

/** Names in columns, line below line, whose numbers of copies weren't recognised. */
function stackedNames(cells: Cell[], named: NamedInstruments): Cell[] {
	// A name, not a sentence with an instrument in it.
	const names = cells.filter((cell) => cell.text.split(' ').length <= 6 && named(cell.text.replace(COPIES, '')).length > 0);
	const line = median(names.map((cell) => cell.y1 - cell.y0));
	const stacked = names.filter((cell) =>
		names.some((other) => {
			const apart = Math.abs(middle(other) - middle(cell));
			return other !== cell && apart > line * 0.8 && apart < line * LINES_APART && Math.abs(other.x0 - cell.x0) < line * 4;
		})
	);
	return stacked.length >= NAMES_MIN ? stacked : [];
}

function readList(cells: Cell[], named: NamedInstruments): string[] | undefined {
	const joined = withCopies(cells);
	const withNumber = joined.filter((cell) => isCounted(cell, named));
	const stacked = stackedNames(joined, named);
	const counted = stacked.length > withNumber.length ? stacked : withNumber;
	if (counted.length < LIST_MIN) return undefined;

	const top = Math.min(...counted.map((cell) => cell.y0));
	const bottom = Math.max(...counted.map((cell) => cell.y1));
	const line = median(counted.map((cell) => cell.height));
	// Columns by where their entries start, left to right.
	const columns: { x: number; cells: Cell[] }[] = [];
	for (const cell of [...counted].sort((a, b) => a.x0 - b.x0)) {
		const column = columns.at(-1);
		if (column && cell.x0 - column.x < line * 4) column.cells.push(cell);
		else columns.push({ x: cell.x0, cells: [cell] });
	}
	return columns.flatMap(({ x }, index) => {
		const end = columns[index + 1]?.x ?? Infinity;
		const entries: { text: string; y: number }[] = [];
		const column = joined
			.filter((cell) => cell.x0 > x - line * 2 && cell.x0 < end - line * 2 && cell.y0 > top - line * 4 && cell.y1 < bottom + line * 5)
			.sort((a, b) => middle(a) - middle(b));
		for (const cell of column) {
			const last = entries.at(-1);
			const near = last && middle(cell) - last.y < line * LINES_APART;
			if (last && near && !isCounted(cell, named) && (openBracket(last.text) || cell.text.startsWith('('))) {
				// "Percussion", then below it "(Suspended Cymbal," and "Tambourine)".
				last.text += ` ${cell.text}`;
				last.y = middle(cell);
			} else {
				const text = cell.text.replace(COPIES, '');
				if (named(text).length) entries.push({ text, y: middle(cell) });
			}
		}
		return entries.map((entry) => entry.text);
	});
}

/** A part number alone beside a staff: "I", "2", "1.2.", "II" read as "11" or "ll". */
const STAFF_NUMBER = /^(?:[1-4]|[1-4]\.?[ ,/&-]*[1-4]\.?|[Il|1]{1,3}|IV)\.?$/;
/** The names beside the staves start within this share of the page's width. */
const STAVES_LEFT = 0.24;
/** Fewer instruments than this aren't a score's first page but a line of text naming one. */
const STAVES_MIN = 4;

function readStaves(cells: Cell[], page: ScorePage, named: NamedInstruments): string[] | undefined {
	const left = cells.filter((cell) => cell.x0 < page.width * STAVES_LEFT).sort((a, b) => middle(a) - middle(b));
	const names: Cell[] = [];
	for (let i = 0; i < left.length; i++) {
		const cell = { ...left[i] };
		let own = named(cell.text);
		// "Bass" over "Clarinet", "Mallet" over "Percussion": one name on two lines.
		const at = left.findIndex((each, j) => j > i && j < i + 4 && middle(each) - middle(cell) > cell.height * 0.5 && each.x0 < cell.x1 && each.x1 > cell.x0);
		const below = left[at];
		if (below && below.y0 - cell.y1 < cell.height && !below.text.startsWith('(')) {
			const text = `${cell.text} ${below.text}`;
			const both = named(text);
			const single = named(below.text);
			if (both.length === 1 && both[0] !== single[0] && both[0] !== own[0]) {
				Object.assign(cell, { text, y1: below.y1, x1: Math.max(cell.x1, below.x1) });
				own = both;
				left.splice(at, 1);
			}
		}
		const last = names.at(-1);
		if (last && cell.y0 - last.y1 < cell.height * 1.5 && (openBracket(last.text) || cell.text.startsWith('('))) {
			// "Bassoon" with "(Bass Clarinet)" under it: both play from the staff.
			last.text += ` ${cell.text}`;
			last.y1 = cell.y1;
		} else if (own.length) names.push(cell);
	}
	if (new Set(names.flatMap((name) => named(name.text))).size < STAVES_MIN) return undefined;

	// The cover's list has names at the left too, each after its number of copies.
	if (withCopies(cells).filter((cell) => cell.x0 < page.width * STAVES_LEFT && isCounted(cell, named)).length >= STAVES_MIN) return undefined;

	// Also when recognition missed the numbers: a list's lines follow close on each other.
	const size = median(names.map((name) => name.height));
	if (median(names.slice(1).map((name, i) => middle(name) - middle(names[i]))) < size * LINES_APART) return undefined;

	// Each number to the name it stands nearest to, right beside it. The digits of a time signature
	// stand there too: larger than the names, and the same beside most staves.
	const numbers = new Map<Cell, string[]>();
	const beside = cells.filter((cell) => STAFF_NUMBER.test(cell.text) && cell.height < size * 1.4);
	for (const cell of beside) {
		const same = beside.filter((each) => each.text === cell.text && Math.abs(each.x0 - cell.x0) < size);
		if (/^\d$/.test(cell.text) && same.length > names.length / 2) continue;
		const near = names
			.filter((name) => cell.x0 >= name.x0 - name.height && cell.x0 < Math.max(name.x1, name.x0) + page.width * 0.06)
			.sort((a, b) => Math.abs(middle(a) - middle(cell)) - Math.abs(middle(b) - middle(cell)))[0];
		if (near && Math.abs(middle(near) - middle(cell)) < page.height * 0.035) numbers.set(near, [...(numbers.get(near) ?? []), cell.text]);
	}
	return names.map((name) => (/(?<![\p{L}\d])(?:[1-8]|[IV]{1,3})(?![\p{L}\d])/u.test(name.text) ? name.text : [name.text, ...(numbers.get(name) ?? [])].join(' ')));
}

/** The names on one page: from the list of parts, else from beside the staves; undefined when it has neither. */
export function readScoreNames(page: ScorePage, named: NamedInstruments): ScoreNames | undefined {
	const cells = toCells(page);
	const list = readList(cells, named);
	if (list) return { kind: 'list', labels: list };
	const staves = readStaves(cells, page, named);
	return staves && { kind: 'staves', labels: staves };
}
