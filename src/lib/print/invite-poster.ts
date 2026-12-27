import { DEFAULT_LOGO, mix, shownLogo } from '#lib/branding.ts';
import * as t from '#lib/i18n/texts.ts';
import { titleLines } from './arch.ts';
import { programLines, timeOf, type Invitation } from './invitation.ts';
import { balance } from './lines.ts';
import { BERRIES, VINE } from './vine.ts';

/**
 * The picture for inviting guests (#608), drawn on the member's own device. It looks like the
 * concert's poster and the Programmheft (.impeccable/design-full.md, "Print"); the website draws
 * the same one (bachkreis-seite, src/lib/poster.ts). Loaded only when someone opens the invitation.
 */
export type PictureFormat = 'post' | 'story';
export type PictureColour = 'colour' | 'black';

/** The widths and heights messengers and Instagram show whole. */
export const SIZES: Record<PictureFormat, { width: number; height: number }> = {
	post: { width: 1080, height: 1350 },
	story: { width: 1080, height: 1920 }
};

/** The orchestra as its posters show it. */
export interface PosterBrand {
	name: string;
	/** The logo as shown in the app. */
	logo: string;
	/** With emblem and vines, or without ("plain"). */
	bold: boolean;
	/** A printed cover's colour and the text on it, and the accent on black. */
	cover: { field: string; ink: string };
	accentDark: string;
}

/** The sheet, its text, the title with the labels, and the vines and the emblem quieter than those. */
export function paletteOf(colour: PictureColour, { cover, accentDark }: Pick<PosterBrand, 'cover' | 'accentDark'>) {
	if (colour === 'colour') return { field: cover.field, ink: cover.ink, accent: cover.ink, vine: mix(cover.field, cover.ink, 0.45), emblem: mix(cover.field, '#000000', 0.07) };
	const field = '#0b0b0a';
	return { field, ink: '#f2eee4', accent: accentDark, vine: mix(field, accentDark, 0.55), emblem: mix(field, accentDark, 0.16) };
}

/** The title's largest size, and the radius of its arch. */
const TITLE = 228;
const RADIUS = 2100;
const MARGIN = 72;

/** One line of the picture. */
interface Line {
	text: string;
	size: number;
	weight?: 600 | 700;
	/** Letters set apart, for the small capitals of a label. */
	spacing?: number;
	accent?: boolean;
	/** Never broken but made smaller instead. */
	whole?: boolean;
}

/** What stands in the middle, in groups: with whom, when, where, what. */
function groupsOf(invitation: Invitation): Line[][] {
	const { day, partners, place, address, pieces } = invitation;
	const time = timeOf(invitation);
	const lines = (...all: (Line | false)[]) => all.filter((line) => !!line);
	return [
		lines(!!partners.length && { text: t.partners.with(partners), size: 50 }),
		lines({ text: day.toUpperCase(), size: 150, weight: 700, accent: true, whole: true }, !!time && { text: time, size: 78, weight: 700 }),
		lines(!!place && { text: place, size: 58, weight: 700 }, !!address && { text: address, size: 42 }),
		pieces.length ? [{ text: t.concert.program.toUpperCase(), size: 34, weight: 700 as const, spacing: 6, accent: true }, ...programLines(pieces).map((text) => ({ text, size: 45 }))] : []
	].filter((group) => group.length);
}

/** Draws the emblem into a square at (x, y). */
type Emblem = (c: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string) => void;

/** The built-in logo as lettering in one colour; any other can't be drawn in a shade of the sheet, so it is only faint. */
export async function emblemOf(logo: string): Promise<Emblem> {
	if (logo === shownLogo(DEFAULT_LOGO)) {
		const svg = await (await fetch('/logo-line.svg')).text();
		const lettering = new Path2D(/ d="([^"]+)"/.exec(svg)?.[1]);
		return (c, x, y, size, fill) => {
			c.save();
			c.translate(x, y);
			// Its viewBox.
			c.scale(size / 256, size / 256);
			c.fillStyle = fill;
			c.fill(lettering, 'evenodd');
			c.restore();
		};
	}
	const image = new Image();
	// Without the server's leave a logo from elsewhere would lock the canvas: then the picture has none.
	image.crossOrigin = 'anonymous';
	image.src = logo;
	const there = await image.decode().then(
		() => true,
		() => false
	);
	return (c, x, y, size) => {
		if (!there) return;
		const scale = size / Math.max(image.naturalWidth || 1, image.naturalHeight || 1);
		const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
		c.save();
		c.globalAlpha = 0.12;
		c.drawImage(image, x + (size - width) / 2, y + (size - height) / 2, width, height);
		c.restore();
	};
}

/** A line of script centred on an arch whose highest point is (x, y), letter by letter. */
export function drawArch(c: CanvasRenderingContext2D, line: string, x: number, y: number) {
	const width = c.measureText(line).width;
	const letters = [...line];
	letters.forEach((letter, i) => {
		const own = c.measureText(letter).width;
		// Measured with the letters before it, so the pairs keep their kerning.
		const middle = c.measureText(letters.slice(0, i + 1).join('')).width - own / 2 - width / 2;
		c.save();
		c.translate(x, y + RADIUS);
		c.rotate(middle / RADIUS);
		c.fillText(letter, 0, -RADIUS);
		// The script alone is too thin to read from a distance.
		c.strokeText(letter, 0, -RADIUS);
		c.restore();
	});
}

export function drawVines(c: CanvasRenderingContext2D, width: number, height: number, colour: string) {
	const [vine, berries] = [new Path2D(VINE), new Path2D(BERRIES)];
	c.strokeStyle = colour;
	c.fillStyle = colour;
	c.lineCap = 'round';
	c.lineJoin = 'round';
	c.lineWidth = 4;
	for (const turned of [false, true]) {
		c.save();
		if (turned) {
			c.translate(width, height);
			c.rotate(Math.PI);
		}
		c.translate(26, 26);
		c.scale(0.6, 0.6);
		c.stroke(vine);
		c.fill(berries);
		c.restore();
	}
}

/** The fonts of the look in use, loaded: a canvas doesn't wait for them itself. */
export async function loadFonts() {
	const style = getComputedStyle(document.documentElement);
	const [display, script] = [style.getPropertyValue('--font-display'), style.getPropertyValue('--font-script')];
	await Promise.all([`700 40px ${display}`, `600 40px ${display}`, `40px ${script}`].map((font) => document.fonts.load(font)));
	return { display, script };
}

export async function drawInvitePoster(canvas: HTMLCanvasElement, invitation: Invitation, brand: PosterBrand, { format, colour }: { format: PictureFormat; colour: PictureColour }) {
	const [{ display, script }, emblem] = await Promise.all([loadFonts(), brand.bold ? emblemOf(brand.logo) : undefined]);
	const { width: W, height: H } = SIZES[format];
	canvas.width = W;
	canvas.height = H;
	const c = canvas.getContext('2d');
	if (!c) throw new Error('No canvas');
	const palette = paletteOf(colour, brand);
	const inner = W - 2 * MARGIN;
	// Instagram lays its own buttons over the top and bottom of a story.
	const edge = format === 'story' ? 250 : MARGIN;
	const foot = H - edge;

	const font = (family: string, size: number, weight = 400, spacing = 0) => {
		c.font = `${weight} ${size}px ${family}`;
		c.letterSpacing = `${spacing}px`;
	};
	const measure = (line: string) => c.measureText(line).width;

	// The sheet, and the emblem behind the title: it fades out downwards, so nothing disturbs the smaller text.
	c.fillStyle = palette.field;
	c.fillRect(0, 0, W, H);
	if (emblem) {
		emblem(c, W / 2 - 610, edge + 430 - 610, 1220, palette.emblem);
		const fade = c.createLinearGradient(0, edge + 380, 0, edge + 800);
		fade.addColorStop(0, `${palette.field}00`);
		fade.addColorStop(1, palette.field);
		c.fillStyle = fade;
		c.fillRect(0, edge + 380, W, H);
		drawVines(c, W, H, palette.vine);
	}

	// Head: whose concert it is.
	c.textBaseline = 'alphabetic';
	c.textAlign = 'center';
	c.fillStyle = palette.ink;
	font(display, 46, 700, 4);
	const name = brand.name.toUpperCase();
	// Between the vines.
	font(display, 46 * Math.min(1, (inner - 190) / measure(name)), 700, 4);
	c.fillText(name, W / 2 + 2, edge + 40);

	// Foot: tickets, beside the second vine, not over it.
	let footTop = foot;
	if (invitation.ticketNote) {
		font(display, 42, 600);
		const note = balance(invitation.ticketNote, measure, inner - 2 * 170);
		note.forEach((line, i) => c.fillText(line, W / 2, foot - (note.length - 1 - i) * 48));
		footTop -= note.length * 48;
	}

	// The title on an arch, as large as fits.
	const title = titleLines(invitation.title);
	font(script, 100);
	const size = Math.min(TITLE, (100 * inner) / Math.max(...title.map(measure)));
	font(script, size);
	c.fillStyle = palette.accent;
	c.strokeStyle = palette.accent;
	c.lineWidth = size * 0.016;
	c.lineJoin = 'round';
	const first = edge + 80 + size * 0.9;
	title.forEach((line, i) => drawArch(c, line, W / 2, first + i * size * 0.92));
	const top = first + (title.length - 1) * size * 0.92 + size * 0.46;

	// The middle: every group centred, as large as fits, the room left over shared between them.
	const groups = groupsOf(invitation);
	/** All groups from `from` with `gap` between them, and how high they are; without `paint` it only measures. */
	const lay = (scale: number, gap: number, from: number, paint: boolean) => {
		let y = from;
		groups.forEach((group, i) => {
			if (i) y += gap;
			for (const line of group) {
				const spacing = (line.spacing ?? 0) * scale;
				let px = line.size * scale;
				font(display, px, line.weight ?? 600, spacing);
				if (line.whole) px *= Math.min(1, inner / measure(line.text));
				font(display, px, line.weight ?? 600, spacing);
				c.fillStyle = line.accent ? palette.accent : palette.ink;
				for (const part of line.whole ? [line.text] : balance(line.text, measure, inner)) {
					// Capitals and figures stand on the line without anything below it.
					y += px * (line.whole ? 0.92 : 1.16);
					// The spacing after the last letter would push the word off the middle.
					if (paint) c.fillText(part, W / 2 + spacing / 2, y);
				}
			}
		});
		return y - from;
	};
	const room = footTop - 40 - top;
	let scale = 1.2;
	while (lay(scale, 42 * scale, 0, false) > room && scale > 0.4) scale -= 0.02;
	const spare = Math.max(0, room - lay(scale, 42 * scale, 0, false));
	const gap = 42 * scale + Math.min(60, spare / (groups.length + 1));
	lay(scale, gap, top + Math.max(0, room - lay(scale, gap, 0, false)) / 2, true);
}
