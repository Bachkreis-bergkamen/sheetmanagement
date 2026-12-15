import { describe, expect, it } from 'vitest';
import { decodeEntities, formsOf, textOf } from './forms.ts';

const page = `
<h1>Geige 3/4</h1>
<!--[--><form method="POST" action="?/lend" aria-label="Verleihen">
	<label for="who">Wer bekommt es?</label>
	<select id="who" name="email" required><option value="">–</option><option value="anna@example.org" selected>Anna &amp; Co</option></select>
	<label>Bis <input type="date" name="due" min="2026-12-14"></label>
	<label><input type="radio" name="handover" value="neu" checked> Neu</label>
	<label><input type="radio" name="handover" value="gebraucht"> Gebraucht</label>
	<textarea name="note" maxlength="500">Mit Koffer</textarea>
	<input type="hidden" name="loan" value="l1">
	<button>Verleihen</button>
	<button formaction="?/remove" class="danger">Löschen</button>
</form><!--]-->
<h2>Suche</h2>
<form action="/stuecke"><input name="q" placeholder="Titel"><button type="submit">Suchen</button></form>
<form method="post" action="/profil?/practice"><input type="checkbox" name="on" checked disabled><button disabled>Nein</button></form>
<template><form method="post" action="?/hidden"><input name="x"></form></template>`;

describe('the forms of a page', () => {
	it('reads actions, fields with labels and options, and buttons with their own actions', () => {
		expect(formsOf(page, '/leihinstrumente/g1')).toEqual([
			{
				action: 'lend',
				method: 'post',
				heading: 'Verleihen',
				fields: [
					{
						name: 'email',
						type: 'select',
						label: 'Wer bekommt es?',
						required: true,
						options: [
							{ value: '', label: '–' },
							{ value: 'anna@example.org', label: 'Anna & Co', selected: true }
						]
					},
					{ name: 'due', type: 'date', label: 'Bis', min: '2026-12-14' },
					{
						name: 'handover',
						type: 'radio',
						label: 'Neu',
						value: 'neu',
						checked: true,
						options: [
							{ value: 'neu', label: 'Neu', selected: true },
							{ value: 'gebraucht', label: 'Gebraucht' }
						]
					},
					{ name: 'note', type: 'textarea', value: 'Mit Koffer', maxLength: 500 },
					{ name: 'loan', type: 'hidden', value: 'l1' }
				],
				buttons: [{ label: 'Verleihen' }, { label: 'Löschen', action: 'remove' }]
			},
			{ action: '/stuecke', method: 'get', heading: 'Suche', fields: [{ name: 'q', type: 'text', placeholder: 'Titel' }], buttons: [{ label: 'Suchen' }] }
		]);
	});

	it('names a form that posts to another page by its path', () => {
		expect(formsOf('<form method="post" action="/profil?/practice"><input name="minutes"></form>', '/ueben/x')).toEqual([
			{ action: 'practice', method: 'post', path: '/profil', fields: [{ name: 'minutes', type: 'text' }], buttons: [] }
		]);
	});

	it('names a button that posts to another page by its own path', () => {
		const html = '<form method="post" action="?/save"><input name="a"><button>Speichern</button><button formaction="/profil?/password">Passwort</button></form>';
		expect(formsOf(html, '/p')[0].buttons).toEqual([{ label: 'Speichern' }, { label: 'Passwort', action: 'password', path: '/profil' }]);
	});

	it('leaves out the app’s frame around the page', () => {
		const html = '<header><form method="post" action="/demo"><button name="rolle" value="x">X</button></form></header><main><form method="post" action="?/save"><input name="a"></form></main>';
		expect(formsOf(html, '/p').map((form) => form.action)).toEqual(['save']);
	});

	it('reads a ">" inside an attribute as part of its value', () => {
		const html = '<form method="post" action="?/save" aria-label="A > B"><label for="n">Notiz <span title="x > y">!</span></label><input id="n" name="note" value="Bus > Zug" required><select name="s"><option value="a>b" selected>A</option></select><button title="1 > 0">OK</button></form>';
		expect(formsOf(html, '/p')).toEqual([
			{
				action: 'save',
				method: 'post',
				heading: 'A > B',
				fields: [
					{ name: 'note', type: 'text', label: 'Notiz !', value: 'Bus > Zug', required: true },
					{ name: 's', type: 'select', options: [{ value: 'a>b', label: 'A', selected: true }] }
				],
				buttons: [{ label: 'OK' }]
			}
		]);
	});

	it('lists submit inputs and empty buttons, named or not', () => {
		const html = '<form method="post" action="?/close"><input type="submit" value="Schließen"><input type="submit" name="mode" value="all" formaction="?/closeAll"><button aria-label="Weg"></button></form>';
		expect(formsOf(html, '/p')).toEqual([
			{ action: 'close', method: 'post', fields: [], buttons: [{ label: 'Schließen' }, { label: 'all', action: 'closeAll', name: 'mode', value: 'all' }, { label: 'Weg' }] }
		]);
	});

	it('takes text out of HTML', () => {
		expect(textOf('<b>Anna</b>&nbsp;&amp; <script>x()</script>Ben <!-- c -->')).toBe('Anna & Ben');
	});

	it('takes out scripts and comments that a removed piece had split', () => {
		expect(textOf('a<scr<script>x</script>ipt>y</script>b <!<!-- -->-- c -->d')).toBe('ab d');
		const html = '<form method="post" action="?/save"><input name="a"></form><scr<!-- -->ipt><form method="post" action="?/hidden"><input name="x"></form></script>';
		expect(formsOf(html, '/p').map((form) => form.action)).toEqual(['save']);
	});

	it('keeps a character reference past Unicode as written instead of failing', () => {
		expect(decodeEntities('&#x1F3BB; &#99999999; &#x110000;')).toBe('🎻 &#99999999; &#x110000;');
	});
});
