/**
 * The forms of a rendered page, for the page tools (docs/wiki/MCP.md): what an app can send with
 * submit_form. Read from the HTML the member's browser would get, so it holds exactly the forms
 * their rights show them, with the field names the actions read. Svelte's server output is
 * regular enough for a small tokenizer; this is no general HTML parser.
 */

export interface FormField {
	name: string;
	/** text, number, date, checkbox, radio, hidden, select, textarea, ... */
	type: string;
	label?: string;
	value?: string;
	required?: true;
	checked?: true;
	multiple?: true;
	/** For select and radio: the values allowed, with their labels. */
	options?: { value: string; label: string; selected?: true }[];
	min?: string;
	max?: string;
	maxLength?: number;
	placeholder?: string;
}

export interface PageForm {
	/** The action name for submit_form ("" for the page's default action), or a GET form's address. */
	action: string;
	method: 'post' | 'get';
	/** Another page the form posts to, when it isn't the page itself. */
	path?: string;
	/** The nearest heading or label before the form, to tell same-looking forms apart. */
	heading?: string;
	fields: FormField[];
	/** Submit buttons, with the action each one sends when it has its own (formaction), and its page when that's another. */
	buttons: { label: string; action?: string; path?: string; name?: string; value?: string }[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '' };

export function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
		if (code[0] === '#') {
			const point = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
			// fromCodePoint throws past U+10FFFF: such a reference stays as written.
			return Number.isInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
		}
		return ENTITIES[code.toLowerCase()] ?? whole;
	});
}

/**
 * A tag's attributes, quoted values whole: Svelte doesn't escape ">" inside an attribute
 * (value="Bus > Zug"), so a plain [^>]* would end the tag there.
 */
const ATTRS = String.raw`(?:"[^"]*"|'[^']*'|[^>"'])*`;
const tags = (source: string) => new RegExp(source.replaceAll('ATTRS', ATTRS), 'gi');
const ANY_TAG = tags(String.raw`<ATTRS>`);
const FORM = tags(String.raw`<form\b(ATTRS)>([\s\S]*?)<\/form>`);
const HEADING = tags(String.raw`<(h[1-4]|legend|summary)\bATTRS>([\s\S]*?)<\/\1>`);
const LABEL = tags(String.raw`<label\b(ATTRS)>([\s\S]*?)<\/label>`);
const OPTION = tags(String.raw`<option\b(ATTRS)>([\s\S]*?)<\/option>`);
const ELEMENTS = tags(
	String.raw`<(input)\bATTRS>|<(select)\b(ATTRS)>([\s\S]*?)<\/select>|<(textarea)\b(ATTRS)>([\s\S]*?)<\/textarea>|<(button)\b(ATTRS)>([\s\S]*?)<\/button>`
);

/**
 * HTML with every match of the patterns taken out, again until none is left: one pass would leave
 * what a removed piece had split ("<scr<script></script>ipt>" would become "<script>").
 */
function without(html: string, patterns: readonly RegExp[], by = ''): string {
	let before: string;
	let after = html;
	do {
		before = after;
		for (const pattern of patterns) after = after.replace(pattern, by);
	} while (after !== before);
	return after;
}

const COMMENTS = /<!--[\s\S]*?-->/g;

/** The text of some HTML: tags and comments out, spaces collapsed. */
export function textOf(html: string): string {
	return decodeEntities(without(without(html, [COMMENTS, /<(script|style|svg)\b[\s\S]*?<\/\1>/gi]), [ANY_TAG], ' '))
		.replace(/\s+/g, ' ')
		.trim();
}

function attributes(tag: string): Record<string, string> {
	const found: Record<string, string> = {};
	const pattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
	// Past the tag's name.
	const body = tag.replace(/^<\s*[a-z0-9-]+/i, '').replace(/\/?>$/, '');
	for (const match of body.matchAll(pattern)) found[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
	return found;
}

/** "?/lend" → "lend"; "/profil?/practice" → path /profil, action practice; "" → the default action. */
function actionOf(target: string | undefined, page: string): { action: string; path?: string } {
	if (!target) return { action: '' };
	const url = new URL(target, `https://app.invalid${page}`);
	const name = /^\?\/([^&]*)/.exec(url.search)?.[1];
	const path = url.pathname === page ? undefined : url.pathname;
	return { action: name !== undefined ? decodeURIComponent(name) : '', ...(path ? { path } : {}) };
}

const SKIPPED_TYPES = new Set(['submit', 'button', 'reset', 'image', 'file']);

/** The forms of a page's HTML; `page` is its path, for actions that point elsewhere. */
export function formsOf(html: string, page: string): PageForm[] {
	// The page's own content: the app's frame around it (header, menus, the demo's banner) is the same on every page.
	const main = /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? html;
	// Templates and scripts hold no forms the member sees.
	const clean = without(main, [COMMENTS, /<(script|style|template|svg)\b[\s\S]*?<\/\1>/gi]);
	const labels = labelsById(clean);
	const forms: PageForm[] = [];
	let lastHeading: string | undefined;
	let at = 0;
	for (const match of clean.matchAll(FORM)) {
		lastHeading = headingBefore(clean.slice(at, match.index), lastHeading);
		at = match.index + match[0].length;
		const tag = attributes(`<form${match[1]}>`);
		const method = (tag.method ?? 'get').toLowerCase() === 'post' ? 'post' : 'get';
		const target = actionOf(tag.action, page);
		const { fields, buttons } = fieldsOf(match[2], labels, page);
		if (!fields.length && !buttons.length) continue;
		forms.push({
			action: method === 'get' ? (tag.action ?? page) : target.action,
			method,
			...(method === 'post' && target.path ? { path: target.path } : {}),
			...((tag['aria-label'] ?? lastHeading) ? { heading: tag['aria-label'] ?? lastHeading } : {}),
			fields,
			buttons
		});
	}
	return forms;
}

function headingBefore(html: string, fallback: string | undefined): string | undefined {
	const headings = [...html.matchAll(HEADING)];
	const last = headings.at(-1);
	return last ? textOf(last[2]).slice(0, 120) || fallback : fallback;
}

function labelsById(html: string): Map<string, string> {
	const labels = new Map<string, string>();
	for (const match of html.matchAll(LABEL)) {
		const target = attributes(`<label${match[1]}>`).for;
		if (target) labels.set(target, textOf(match[2]));
	}
	return labels;
}

function fieldsOf(html: string, labels: Map<string, string>, page: string): Pick<PageForm, 'fields' | 'buttons'> {
	const fields: FormField[] = [];
	const buttons: PageForm['buttons'] = [];
	const byName = new Map<string, FormField>();
	// The label around a field names it when no `for` does: remember each label's text by position.
	const wrapping = [...html.matchAll(LABEL)].map((match) => ({ from: match.index, to: match.index + match[0].length, text: textOf(match[2]) }));
	const labelAt = (index: number) => wrapping.find((label) => label.from < index && index < label.to)?.text;

	for (const match of html.matchAll(ELEMENTS)) {
		// By the tag's name: an empty button has no content to test.
		if (match[8]) {
			const tag = attributes(`<button${match[9]}>`);
			if ((tag.type ?? 'submit') !== 'submit' || 'disabled' in tag) continue;
			const target = tag.formaction !== undefined ? actionOf(tag.formaction, page) : undefined;
			buttons.push({
				label: (tag['aria-label'] ?? textOf(match[10])).slice(0, 80) || tag.title || '',
				...(target ? { action: target.action, ...(target.path ? { path: target.path } : {}) } : {}),
				...(tag.name ? { name: tag.name, value: tag.value ?? '' } : {})
			});
			continue;
		}
		const raw = match[1] ? match[0] : match[2] ? `<select${match[3]}>` : `<textarea${match[6]}>`;
		const tag = attributes(raw);
		if ('disabled' in tag) continue;
		const type = match[1] ? (tag.type ?? 'text').toLowerCase() : match[2] ? 'select' : 'textarea';
		// A submit input is a button, named or not; only a named one sends its value.
		if (type === 'submit' && match[1]) {
			const target = tag.formaction !== undefined ? actionOf(tag.formaction, page) : undefined;
			buttons.push({
				label: (tag['aria-label'] ?? tag.value ?? '').slice(0, 80) || tag.title || '',
				...(target ? { action: target.action, ...(target.path ? { path: target.path } : {}) } : {}),
				...(tag.name ? { name: tag.name, value: tag.value ?? '' } : {})
			});
			continue;
		}
		if (!tag.name) continue;
		if (SKIPPED_TYPES.has(type)) continue;
		const label = (tag.id && labels.get(tag.id)) || tag['aria-label'] || labelAt(match.index) || undefined;
		const value = type === 'textarea' ? decodeEntities(match[7]) : type === 'select' ? undefined : tag.value;

		// Radios and checkboxes of one name are one field with options.
		const earlier = byName.get(tag.name);
		if (earlier && (type === 'radio' || type === 'checkbox') && earlier.type === type) {
			earlier.options ??= [{ value: earlier.value ?? 'on', label: earlier.label ?? earlier.value ?? '', ...(earlier.checked ? { selected: true as const } : {}) }];
			earlier.options.push({ value: tag.value ?? 'on', label: label ?? tag.value ?? '', ...('checked' in tag ? { selected: true as const } : {}) });
			if ('checked' in tag) earlier.checked = true;
			if (type === 'checkbox') earlier.multiple = true;
			continue;
		}
		const field: FormField = {
			name: tag.name,
			type,
			...(label ? { label: label.slice(0, 160) } : {}),
			...(value !== undefined && value !== '' ? { value: value.slice(0, 2000) } : {}),
			...('required' in tag ? { required: true as const } : {}),
			...('checked' in tag ? { checked: true as const } : {}),
			...('multiple' in tag ? { multiple: true as const } : {}),
			...(tag.min ? { min: tag.min } : {}),
			...(tag.max ? { max: tag.max } : {}),
			...(tag.maxlength && Number.isFinite(Number(tag.maxlength)) ? { maxLength: Number(tag.maxlength) } : {}),
			...(tag.placeholder ? { placeholder: tag.placeholder.slice(0, 120) } : {})
		};
		if (type === 'select') {
			field.options = [...match[4].matchAll(OPTION)].map((option) => {
				const attrs = attributes(`<option${option[1]}>`);
				const text = textOf(option[2]);
				return { value: attrs.value ?? text, label: text, ...('selected' in attrs ? { selected: true as const } : {}) };
			});
		}
		byName.set(tag.name, field);
		fields.push(field);
	}
	return { fields, buttons };
}
