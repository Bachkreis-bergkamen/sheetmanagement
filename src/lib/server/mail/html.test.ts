import { describe, expect, it } from 'vitest';
import { brandColours } from '#lib/branding.ts';
import { mailHtml, type MailLook } from './html.ts';

const look: MailLook = { name: 'Bachkreis Bergkamen', colours: brandColours('#e6b422'), look: 'bold', logoCid: 'logo', origin: 'https://noten.example.org', lang: 'de' };
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map(([, href]) => href);

describe('mailHtml (#630)', () => {
	const text = [
		'Hallo Mia,',
		'',
		'am Montag ist Probe.',
		'',
		'Antworten:',
		'Ich komme: https://noten.example.org/antwort/abc?a=yes',
		'Ich kann nicht: https://noten.example.org/antwort/abc?a=no',
		'',
		'In der App:',
		'https://noten.example.org/kalender/1',
		'',
		'-- ',
		'Bachkreis Bergkamen',
		'Keine Erinnerungen mehr per E-Mail: https://noten.example.org/profil/hinweise#email'
	].join('\n');
	const html = mailHtml('Probe: Kommst du?', text, look, { label: 'In der App öffnen', url: 'https://noten.example.org/kalender/1', lead: 'In der App:' });

	it('makes the mail’s own link a button, answers small ones, and keeps the way out', () => {
		expect(hrefs(html)).toEqual([
			'https://noten.example.org/antwort/abc?a=yes',
			'https://noten.example.org/antwort/abc?a=no',
			'https://noten.example.org/kalender/1',
			'https://noten.example.org/profil/hinweise#email'
		]);
		expect(html).toContain('>In der App öffnen</a>');
		expect(html).toContain('>Ich komme</a>');
		expect(html).not.toContain('In der App:');
	});

	it('loads nothing from outside', () => {
		expect([...html.matchAll(/src="([^"]*)"/g)].map(([, src]) => src)).toEqual(['cid:logo']);
		expect(html).not.toMatch(/url\(|@import|<link/);
	});

	it('leaves what a visitor wrote as text: no markup, no link of theirs', () => {
		const visitor = mailHtml('[Website] <b>Hi</b>', 'Eve <eve@example.org>\n\n<script>x</script> "a"\nHier klicken: https://böse.example/x\nhttps://noten.example.org.evil.example/', { ...look, logoCid: undefined });
		expect(hrefs(visitor)).toEqual([]);
		expect(visitor).not.toMatch(/<script|<b>|<img/i);
		expect(visitor).toContain('&#60;script&#62;');
	});

	it('says everything the plain text says', () => {
		for (const words of ['Hallo Mia,', 'am Montag ist Probe.', 'Antworten:', 'Ich kann nicht', 'Bachkreis Bergkamen']) expect(html).toContain(words);
	});

	it('makes no button of an address the text doesn’t have on a line of its own', () => {
		expect(hrefs(mailHtml('A', 'Nur Text', look, { label: 'Los', url: 'https://noten.example.org/x' }))).toEqual([]);
	});
});
