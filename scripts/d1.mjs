/**
 * Read-only queries against the live database (D1 "noten") through Wrangler, for the scripts in
 * this folder. Needs `pnpm exec wrangler login` once on this machine; nothing here writes.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Wrangler's own entry, run with this Node and no shell, so no quoting gets between the SQL and it.
// (`--file` would be simpler, but Wrangler then reports a summary instead of the rows.)
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));

/** Runs the statements (separated by ";") and returns each one's rows. */
export function query(sql) {
	const run = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'noten', '--remote', '--json', '--command', sql], {
		encoding: 'utf8'
	});
	const start = run.stdout.indexOf('[');
	if (run.status !== 0 || start < 0) {
		throw new Error(`Wrangler failed (is it logged in? \`pnpm exec wrangler login\`):\n${run.stdout}\n${run.stderr}`.trim());
	}
	return JSON.parse(run.stdout.slice(start)).map((result) => result.results);
}
