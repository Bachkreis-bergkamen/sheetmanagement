#!/usr/bin/env node
/**
 * RICE scores for issues (docs/prioritisation.md): Reach × Impact × Confidence ÷ Effort.
 *
 *   node .github/scripts/rice.mjs --issue 429   score one issue: rewrite its RICE table, set its prio label
 *   node .github/scripts/rice.mjs --report      print the open issues ranked by score (pnpm rice)
 *
 * An issue's score lives in a small table at the top of its body, between two markers:
 *
 *   <!-- rice -->
 *   | Reach | Impact | Confidence | Effort | **RICE** |
 *   |:-:|:-:|:-:|:-:|:-:|
 *   | 6 | 0.5 | 80 % | 0.25 | **9.6** |
 *
 *   _Why:_ …
 *   <!-- /rice -->
 *
 * To re-estimate, edit the four numbers in the table; the workflow (.github/workflows/rice.yml)
 * recomputes the score and the label. A new issue from a template has no table yet: its form answers
 * ("### Reach" …) become the table, and the form sections are taken out of the body. An issue without
 * a table and without form answers (a tracking issue like the roadmap) is left alone. A value that's
 * missing shows as "?", and then the score stays empty and the label is not touched.
 *
 * Needs the GitHub CLI (`gh`), logged in, or GH_TOKEN in CI.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const START = '<!-- rice -->';
const END = '<!-- /rice -->';
const FIELDS = ['Reach', 'Impact', 'Confidence', 'Effort'];

/** Score bands for the prio labels. Keep in step with docs/prioritisation.md. */
const BANDS = [
	{ min: 8, label: 'prio: high' },
	{ min: 2, label: 'prio: medium' },
	{ min: 0, label: 'prio: low' }
];
const PRIO_LABELS = BANDS.map((b) => b.label);

/** The first number in a cell or form answer ("6 – many members", "80 %"), or null. */
function number(text) {
	const m = /(\d+(?:[.,]\d+)?)/.exec(text ?? '');
	return m ? Number(m[1].replace(',', '.')) : null;
}

/** { reach, impact, confidence (0–1), effort } from a RICE table, or null when there is none. */
function readTable(body) {
	const i = body.indexOf(START);
	const j = body.indexOf(END);
	if (i < 0 || j < i) return null;
	const rows = body
		.slice(i, j)
		.split('\n')
		.filter((line) => line.trim().startsWith('|'));
	// Header, alignment row, values.
	if (rows.length < 3) return null;
	const cells = rows[2].split('|').slice(1, -1);
	const [reach, impact, confidence, effort] = cells.map(number);
	const why = /_Why:_\s*([\s\S]*?)\s*$/.exec(body.slice(i + START.length, j))?.[1] ?? '';
	return { reach, impact, confidence: confidence == null ? null : confidence / 100, effort, why };
}

/** The answers of the issue form's RICE dropdowns, or null when the form had none. */
function readForm(body) {
	const values = {};
	let found = false;
	for (const field of FIELDS) {
		const m = new RegExp(`^### ${field}\\s*\\n+([^\\n]*)`, 'm').exec(body);
		if (m) found = true;
		values[field.toLowerCase()] = m ? number(m[1]) : null;
	}
	if (!found) return null;
	if (values.confidence != null) values.confidence /= 100;
	values.why = '';
	return values;
}

/** The form's RICE sections taken out, so the table is the only place the values live. */
function withoutForm(body) {
	let out = body;
	for (const field of FIELDS) out = out.replace(new RegExp(`^### ${field}\\s*\\n+[^\\n]*\\n*`, 'm'), '');
	return out.trim();
}

function score({ reach, impact, confidence, effort }) {
	if ([reach, impact, confidence, effort].some((v) => v == null) || effort <= 0) return null;
	return (reach * impact * confidence) / effort;
}

function format(s) {
	if (s == null) return '?';
	return s >= 10 ? String(Math.round(s)) : String(Math.round(s * 10) / 10);
}

function labelFor(s) {
	return s == null ? null : BANDS.find((b) => s >= b.min).label;
}

const show = (v) => (v == null ? '?' : String(v));

function renderTable(v) {
	const s = score(v);
	const confidence = v.confidence == null ? '?' : `${Math.round(v.confidence * 100)} %`;
	return [
		START,
		'| Reach | Impact | Confidence | Effort | **RICE** |',
		'|:-:|:-:|:-:|:-:|:-:|',
		`| ${show(v.reach)} | ${show(v.impact)} | ${confidence} | ${show(v.effort)} | **${format(s)}** |`,
		'',
		`_Why:_ ${v.why || '…'}`,
		END
	].join('\n');
}

/** The body with a fresh table at the top, or null when the issue isn't scored. */
function rescore(body) {
	const table = readTable(body);
	if (table) {
		const i = body.indexOf(START);
		const j = body.indexOf(END) + END.length;
		return { body: body.slice(0, i) + renderTable(table) + body.slice(j), values: table };
	}
	const form = readForm(body);
	if (form) return { body: `${renderTable(form)}\n\n${withoutForm(body)}`, values: form };
	return null;
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });

function scoreIssue(number) {
	const issue = JSON.parse(gh('issue', 'view', number, '--json', 'body,labels'));
	const result = rescore(issue.body ?? '');
	if (!result) return console.log(`#${number}: no RICE table, left alone`);
	if (result.body !== issue.body) {
		const file = join(tmpdir(), `rice-${number}.md`);
		writeFileSync(file, result.body);
		gh('issue', 'edit', number, '--body-file', file);
		unlinkSync(file);
	}
	const s = score(result.values);
	const want = labelFor(s);
	const has = issue.labels.map((l) => l.name).filter((n) => PRIO_LABELS.includes(n));
	if (want && (has.length !== 1 || has[0] !== want)) {
		const args = ['issue', 'edit', number, '--add-label', want];
		for (const old of has.filter((n) => n !== want)) args.push('--remove-label', old);
		gh(...args);
	}
	console.log(`#${number}: RICE ${format(s)}${want ? ` → ${want}` : ''}`);
}

function report() {
	const issues = JSON.parse(gh('issue', 'list', '--state', 'open', '--limit', '500', '--json', 'number,title,body'));
	const rows = issues.map((i) => ({ ...i, values: readTable(i.body ?? '') }));
	const scored = rows.filter((r) => r.values).map((r) => ({ ...r, s: score(r.values) }));
	scored.sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
	console.log('RICE    R    I     C     E    issue');
	for (const r of scored) {
		const v = r.values;
		const c = v.confidence == null ? '?' : `${Math.round(v.confidence * 100)}%`;
		console.log(
			`${format(r.s).padStart(4)}  ${show(v.reach).padStart(3)}  ${show(v.impact).padStart(4)}  ${c.padStart(4)}  ${show(v.effort).padStart(4)}  #${r.number} ${r.title}`
		);
	}
	const unscored = rows.filter((r) => !r.values);
	if (unscored.length) console.log(`\nNot scored: ${unscored.map((r) => `#${r.number}`).join(', ')}`);
}

const [flag, arg] = process.argv.slice(2);
if (flag === '--issue' && arg) scoreIssue(arg);
else if (flag === '--report') report();
else {
	console.error('Usage: rice.mjs --issue <number> | --report');
	process.exit(1);
}
