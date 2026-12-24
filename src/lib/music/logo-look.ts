/**
 * How a film's or musical's logo sits on a piece's banner, told from its pixels: a dark wordmark
 * turned light ("dark"), a light one as it is ("light"); one on a plain background of its own has
 * the background blended away, so only its letters show ("on-dark", "on-light" turned around);
 * a photo (a musical's production) fades in like a composer's portrait ("photo").
 */
export type LogoLook = 'dark' | 'light' | 'on-dark' | 'on-light' | 'photo';

/** `pixels` is the RGBA data of the logo drawn `size` by `size`. */
export function logoLook(pixels: ArrayLike<number>, size: number): LogoLook {
	const at = (x: number, y: number) => (y * size + x) * 4;
	const luma = (i: number) => (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
	// The edge all round: transparent somewhere is a plain logo; opaque and of one shade a background.
	const edge: number[] = [];
	for (let n = 0; n < size; n++) edge.push(at(n, 0), at(n, size - 1), at(0, n), at(size - 1, n));
	if (edge.every((i) => pixels[i + 3] > 200)) {
		const shades = edge.map(luma);
		const mean = shades.reduce((sum, value) => sum + value, 0) / shades.length;
		const plain = shades.filter((value) => Math.abs(value - mean) < 0.12).length / shades.length > 0.85;
		return !plain ? 'photo' : mean < 0.5 ? 'on-dark' : 'on-light';
	}
	let light = 0;
	let count = 0;
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i + 3] < 128) continue;
		light += luma(i);
		count++;
	}
	return count && light / count < 0.45 ? 'dark' : 'light';
}
