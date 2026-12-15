#!/usr/bin/env node
/**
 * Feature wishes members left on /wuensche (kind "Funktion", still open or planned) as GitHub
 * issues, one each, labelled "enhancement". Reads the live database; writes nothing back.
 *
 *   node scripts/wishes-to-issues.mjs           show what would be created
 *   node scripts/wishes-to-issues.mjs --create  create the issues (gh must be logged in)
 *
 * The repository is public, so an issue carries the wish's title and text and its number of +1s,
 * never who wished it; email addresses and phone numbers in the text are taken out. Read the dry
 * run before creating. Each issue keeps a marker (<!-- wish:ID -->), so a wish already turned into
 * an issue, open or closed, is skipped on the next run.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { query } from './d1.mjs';

// The sheet's words in either language (src/lib/i18n/*/feedbackValues.ts).
const FEATURE = ['Funktion', 'Feature'];
const OPEN = ['offen', 'geplant', 'open', 'planned', ''];

const scrub = (text) =>
	(text ?? '')
		.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[E-Mail entfernt]')
		.replace(/(?:\+|\b0)[\d ()/-]{7,}\d/g, '[Telefonnummer entfernt]')
		.trim();

const votes = (text) => (text ?? '').split(/[,;\s]+/).filter((v) => v.includes('@')).length;

/** The issue for one wish: { title, body }. */
export function buildIssue(wish) {
	const plus = votes(wish.votes);
	const body = [
		`<!-- wish:${wish.id} -->`,
		`From the app's wishes (/wuensche), submitted ${(wish.submitted_at ?? '').slice(0, 10) || 'on an unknown date'}` +
			`${plus ? `, ${plus} × +1` : ''}${wish.status ? `, status "${wish.status}"` : ''}.`,
		'',
		"### What's the problem?",
		'',
		scrub(wish.description) || '_No description given._',
		...(wish.link ? ['', `Link: ${scrub(wish.link)}`] : []),
		...(wish.answer ? ['', '### Answer in the app', '', scrub(wish.answer)] : [])
	].join('\n');
	return { title: scrub(wish.title) || `Wish ${wish.id}`, body };
}

function main() {
	const create = process.argv.includes('--create');
	const list = (values) => values.map((v) => `'${v}'`).join(', ');
	const [wishes] = query(
		`SELECT id, title, description, link, status, answer, votes, submitted_at FROM wishes
			WHERE kind IN (${list(FEATURE)}) AND coalesce(status, '') IN (${list(OPEN)}) ORDER BY id`
	);

	const issues = JSON.parse(execFileSync('gh', ['issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,body'], { encoding: 'utf8' }));
	const done = new Map();
	for (const issue of issues) for (const m of issue.body.matchAll(/<!-- wish:(\d+) -->/g)) done.set(Number(m[1]), issue.number);

	const todo = wishes.filter((wish) => !done.has(wish.id));
	console.log(`${wishes.length} open feature wish(es), ${wishes.length - todo.length} already an issue, ${todo.length} new.`);

	for (const wish of todo) {
		const { title, body } = buildIssue(wish);
		if (!create) {
			console.log(`\n--- would create: ${title}\n${body}`);
			continue;
		}
		const url = execFileSync('gh', ['issue', 'create', '--title', title, '--label', 'enhancement', '--body-file', '-'], { input: body, encoding: 'utf8' }).trim();
		console.log(`Created ${url}`);
	}
	if (!create && todo.length) console.log('\nDry run. Add --create to create these issues.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
