import { drawVines, emblemOf, loadFonts, paletteOf, SIZES, type PosterBrand } from './invite-poster.ts';

/**
 * "Mein Jahr" as a picture to share, drawn on the member's own device in the look of the
 * orchestra's posters. Loaded only at the end of the year's story. Practice time is never on it.
 */
export interface YearPicture {
	/** "Mein Jahr" and "2026": the year is the largest thing on it. */
	title: string;
	year: number;
	/** "mit Bachkreis" */
	orchestra: string;
	counts: { value: number; label: string }[];
	/** The concerts played, in the script of their posters. */
	concerts: string[];
}

const MARGIN = 96;
/** Instagram lays its own buttons over the top and bottom of a story. */
const EDGE = 250;

export async function drawYearPicture(canvas: HTMLCanvasElement, { title, year, orchestra, counts, concerts }: YearPicture, brand: PosterBrand) {
	const [{ display, script }, emblem] = await Promise.all([loadFonts(), brand.bold ? emblemOf(brand.logo) : undefined]);
	const { width: W, height: H } = SIZES.story;
	canvas.width = W;
	canvas.height = H;
	const c = canvas.getContext('2d');
	if (!c) throw new Error('No canvas');
	const palette = paletteOf('colour', brand);
	const inner = W - 2 * MARGIN;
	/** Sets the font and shrinks it until the text fits; returns the size used. */
	const fit = (text: string, family: string, size: number, weight: number, width = inner) => {
		c.font = `${weight} ${size}px ${family}`;
		const used = size * Math.min(1, width / c.measureText(text).width);
		c.font = `${weight} ${used}px ${family}`;
		return used;
	};

	c.fillStyle = palette.field;
	c.fillRect(0, 0, W, H);
	if (emblem) {
		emblem(c, W / 2 - 620, H / 2 - 620, 1240, palette.emblem);
		drawVines(c, W, H, palette.vine);
	}

	c.textAlign = 'center';
	c.textBaseline = 'alphabetic';
	c.fillStyle = palette.ink;
	fit(title, display, 96, 700);
	c.fillText(title, W / 2, EDGE + 90);
	fit(String(year), display, 420, 700);
	c.fillText(String(year), W / 2, EDGE + 430);

	// The counts beside each other, each number over its word.
	const column = inner / counts.length;
	/** One size for all the words, so none looks less important. */
	const words = Math.min(...counts.map(({ label }) => fit(label, display, 60, 600, column - 24)));
	counts.forEach(({ value, label }, i) => {
		const x = MARGIN + column * (i + 0.5);
		fit(String(value), display, 190, 700, column - 24);
		c.fillText(String(value), x, EDGE + 690);
		c.font = `600 ${words}px ${display}`;
		c.fillText(label, x, EDGE + 760);
	});

	// The concerts share the room down to the orchestra's name.
	const [from, foot] = [EDGE + 830, H - EDGE];
	const room = foot - 110 - from;
	const line = Math.min(160, room / Math.max(1, concerts.length));
	const top = from + (room - line * concerts.length) / 2;
	concerts.forEach((concert, i) => {
		const size = fit(concert, script, line * 0.8, 400);
		const y = top + line * (i + 0.7);
		c.fillText(concert, W / 2, y);
		// The script alone is too thin to read on a small screen.
		c.strokeStyle = palette.ink;
		c.lineWidth = size * 0.014;
		c.strokeText(concert, W / 2, y);
	});

	fit(orchestra, display, 56, 700);
	c.fillText(orchestra, W / 2, foot);
}
