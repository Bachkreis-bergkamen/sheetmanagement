/** Breaking text into lines for a canvas, which doesn't do it itself. `measure` says how wide a line is. */

/** Lines no wider than `width`; a single word that is wider, or joined by a no-break space, stays whole. */
export function wrap(text: string, width: number, measure: (line: string) => number): string[] {
	const lines: string[] = [];
	for (const word of text.split(/[ \t\r\n]+/).filter(Boolean)) {
		const line = lines.length ? `${lines.at(-1)} ${word}` : word;
		if (lines.length && measure(line) <= width) lines[lines.length - 1] = line;
		else lines.push(word);
	}
	return lines;
}

/** On as few lines as fit, about equally long: centred text looks torn when one word is left over for the last line. */
export function balance(text: string, measure: (line: string) => number, width: number): string[] {
	let lines = wrap(text, width, measure);
	const wanted = lines.length;
	if (wanted < 2) return lines;
	// Narrower and narrower, for as long as it doesn't take another line.
	for (let narrow = width * 0.96; narrow > 0; narrow *= 0.96) {
		const next = wrap(text, narrow, measure);
		if (next.length > wanted) break;
		lines = next;
	}
	return lines;
}
