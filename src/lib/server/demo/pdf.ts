/**
 * A small PDF for the demo's sample parts, one page unless asked for more: title, composer and part as real text
 * (so "Aus den Noten lesen" finds them) above a few empty staves. Written by hand: the
 * format needs only a handful of objects and a table of their byte offsets.
 */

/** PDF text strings: brackets and backslashes escaped; Latin-1, so umlauts work with WinAnsi. */
const pdfText = (text: string) => text.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\xff]/g, '?');

/** Turns everything drawn after it, clockwise about a point. */
function turnAbout(x: number, y: number, degrees: number): string {
	const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
	return [cos, -sin, sin, cos, x - x * cos - y * sin, y + x * sin - y * cos].map((n) => n.toFixed(5)).join(' ') + ' cm';
}

/** A page of specks at 75 dots per inch, one bit each; the same ones every time. */
const SPECKLED = { width: 620, height: 877 };
function speckled(): string {
	const stride = Math.ceil(SPECKLED.width / 8);
	const bytes = new Uint8Array(stride * SPECKLED.height).fill(255);
	let seed = 5;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 1500; i++) bytes[Math.floor(random() * bytes.length)] &= ~(1 << Math.floor(random() * 8));
	let out = '';
	for (const byte of bytes) out += String.fromCharCode(byte);
	return out;
}

export function samplePdf({
	title,
	composer,
	arranger,
	part,
	pages = 1,
	staves = [],
	tilts = [],
	specks = false,
	pile = []
}: {
	title: string;
	composer?: string;
	arranger?: string;
	part: string;
	/** The same page this many times, for the completeness check (#93). */
	pages?: number;
	/** A score's instruments, one staff each with its name at the left, as scores print them (#249). */
	staves?: string[];
	/** How crooked each page was scanned, in degrees clockwise; 90 or more lies on its side (#455). */
	tilts?: number[];
	/** Scanned through a dirty copier: a picture full of specks lies over every page. */
	specks?: boolean;
	/** Several parts scanned as one file: what each page prints as its part, in place of `part`. */
	pile?: string[];
}): Uint8Array<ArrayBuffer> {
	const width = 595;
	const height = 842;
	const lines: string[] = [];
	const text = (x: number, y: number, size: number, value: string, font = 'F1') =>
		lines.push(`BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(value)}) Tj ET`);
	if (!pile.length) text(56, 790, 11, part, 'F2');
	text(56, 750, 24, title, 'F2');
	if (composer) text(400, 724, 11, composer);
	if (arranger) text(400, 708, 10, `arr. ${arranger}`);
	text(56, 40, 8, 'Demo-Noten · Sheetmanagement');
	// Staves: five lines each, 7 pt apart; a score's closer together, its names left of them.
	const count = staves.length || 9;
	const gap = staves.length ? Math.min(68, 600 / count) : 68;
	const apart = staves.length ? 5 : 7;
	const left = staves.length ? 130 : 56;
	for (let staff = 0; staff < count; staff++) {
		const top = 660 - staff * gap;
		if (staves[staff]) text(56, top - 20, 8, staves[staff]);
		for (let line = 0; line < 5; line++) lines.push(`${left} ${top - line * apart} m ${width - 56} ${top - line * apart} l S`);
	}
	// A score's staves are one system: joined at the left, with barlines, a clef's worth of ink and some notes.
	if (staves.length) {
		const foot = 660 - (count - 1) * gap - 4 * apart;
		lines.push(`${left} 660 m ${left} ${foot} l S`);
		for (let staff = 0; staff < count; staff++) {
			const top = 660 - staff * gap;
			lines.push(`${left + 5} ${top - 18} 8 16 re f`);
			for (let bar = 1; bar <= 4; bar++) lines.push(`${left + bar * 102.25} ${top} m ${left + bar * 102.25} ${top - 4 * apart} l S`);
			for (let note = 0; note < 12; note++) {
				const [x, y] = [left + 34 + note * 33, top - 20 + ((note * 5 + staff * 3) % 8) * 2.5];
				lines.push(`${x} ${y - 2} 5.5 4 re f`, `${x + 5.3} ${y} m ${x + 5.3} ${y + 15} l S`);
			}
		}
	}
	if (specks) lines.push(`q ${width} 0 0 ${height} 0 0 cm /Specks Do Q`);
	const content = `0.4 w\n${lines.join('\n')}`;

	// Catalog, page tree, content and fonts first; then per page its object and how it lies, all drawing the same content.
	const kids = Array.from({ length: pages }, (_, i) => `${6 + 2 * i} 0 R`).join(' ');
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		`<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
		`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
		...Array.from({ length: pages }, (_, i) => {
			const tilt = tilts[i] ?? 0;
			const onSide = Math.round(tilt / 90) * 90;
			const lies = `${turnAbout(width / 2, height / 2, tilt - onSide)}${pile[i] ? `\nBT /F2 11 Tf 56 790 Td (${pdfText(pile[i])}) Tj ET` : ''}`;
			return [
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Rotate ${onSide} /Contents [${7 + 2 * i} 0 R 3 0 R] /Resources << ${specks ? `/XObject << /Specks ${6 + 2 * pages} 0 R >> ` : ''}/Font << /F1 4 0 R /F2 5 0 R >> >> >>`,
				`<< /Length ${lies.length} >>\nstream\n${lies}\nendstream`
			];
		}).flat()
	];
	// Last, so the pages' numbers stay as they are.
	if (specks) {
		const picture = speckled();
		objects.push(`<< /Type /XObject /Subtype /Image /ImageMask true /Width ${SPECKLED.width} /Height ${SPECKLED.height} /BitsPerComponent 1 /Length ${picture.length} >>\nstream\n${picture}\nendstream`);
	}
	let out = '%PDF-1.4\n';
	const offsets: number[] = [];
	objects.forEach((object, i) => {
		offsets.push(out.length);
		out += `${i + 1} 0 obj\n${object}\nendobj\n`;
	});
	const xref = out.length;
	out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
	for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`;
	out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	// One byte per character (Latin-1), so the offsets above are byte offsets.
	return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
