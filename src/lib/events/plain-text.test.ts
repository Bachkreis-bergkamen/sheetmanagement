import { expect, it } from 'vitest';
import { plainText } from './plain-text.ts';

it.each([
	['Beginn 19 Uhr<br>Einlass 18 Uhr', 'Beginn 19 Uhr\nEinlass 18 Uhr'],
	['<p>Noten mitbringen</p><p>Pult auch</p>', 'Noten mitbringen\nPult auch'],
	['<ul><li>Pult</li><li>Stift</li></ul>', 'Pult\nStift'],
	['Kaffee &amp; Kuchen&nbsp;ab 15 Uhr', 'Kaffee & Kuchen ab 15 Uhr'],
	// Decoded once: what was written as text stays text.
	['&amp;lt;b&amp;gt;', '&lt;b&gt;'],
	// Taking out the inner tag must not leave a new one.
	['<scr<b>ipt>x', 'x'],
	['a<br><br><br><br>b', 'a\n\nb'],
	['<p> </p>', undefined],
	['', undefined],
	[undefined, undefined]
])('%s', (html, text) => {
	expect(plainText(html)).toBe(text);
});
