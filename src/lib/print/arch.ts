/**
 * A concert's title on an arch, like on the orchestra's posters: how it breaks into lines and how
 * large it gets, in a drawing 1000 wide (src/lib/components/print/ArchTitle.svelte).
 */

export const WIDTH = 1000;
/** The room for the text, and its largest size. */
const ROOM = 860;
const LARGEST = 190;
/** The circle the lines stand on. */
const RADIUS = 1065;
/** The script's letters are about this wide for their size; the page measures the real width later. */
const LETTER = 0.42;
/** A title that would get smaller than this on one line takes two. */
const SMALLEST_ON_ONE = LARGEST * 0.7;

/** The size at which lines take the room, from their width at `at`. */
export const fitSize = (width: number, at: number) => Math.min(LARGEST, (ROOM / width) * at);

const estimate = (lines: string[]) => fitSize(Math.max(1, ...lines.map((line) => line.length)) * LETTER, 1);

/** The title on one line, or on two of about the same length when it is long. "2." stays with its word. */
export function titleLines(title: string): string[] {
	const words = title.replace(/(\d+\.) (?=\S)/g, '$1\u00a0').split(/[ \t\r\n]+/).filter(Boolean);
	const whole = words.join(' ');
	if (words.length < 2 || estimate([whole]) >= SMALLEST_ON_ONE) return [whole];
	const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
	const longer = (lines: string[]) => Math.max(...lines.map((line) => line.length));
	return splits.reduce((best, split) => (longer(split) < longer(best) ? split : best));
}

/** An arc across the drawing with its highest point at `y`, `half` to each side of the middle. */
function arc(y: number, half: number): string {
	const drop = RADIUS - Math.sqrt(RADIUS ** 2 - half ** 2);
	const [left, right, ends] = [WIDTH / 2 - half, WIDTH / 2 + half, y + drop].map((value) => Math.round(value * 10) / 10);
	return `M${left} ${ends}A${RADIUS} ${RADIUS} 0 0 1 ${right} ${ends}`;
}

export interface Arch {
	size: number;
	height: number;
	/** An arc to write each line on. */
	arcs: string[];
	/** The stroke below the title. */
	rule: string;
}

export function arch(lines: string[], size = estimate(lines)): Arch {
	const first = size * 0.9;
	const last = first + (lines.length - 1) * size * 0.95;
	return {
		size,
		height: Math.round(last + size * 0.44 + 60),
		// Wider than the drawing: a swash at the end must not fall off its arc.
		arcs: lines.map((_, i) => arc(first + i * size * 0.95, WIDTH * 0.6)),
		rule: arc(last + size * 0.44, WIDTH * 0.32)
	};
}
