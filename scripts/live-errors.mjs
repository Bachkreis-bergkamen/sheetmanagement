#!/usr/bin/env node
/**
 * What /einstellungen/status shows about errors, from the live database: the error log by kind
 * (#191) and the background jobs that reported a problem. Read-only, so an agent can look instead
 * of someone pasting the page.
 *
 *   node scripts/live-errors.mjs            the last 7 days
 *   node scripts/live-errors.mjs --days 30  further back
 *   node scripts/live-errors.mjs --json     as JSON
 *
 * The error log keeps no names or addresses (see migrations/0008_error_log.sql). Of the jobs'
 * state only the error and connection-check entries are read: the others hold tokens.
 */
import { query } from './d1.mjs';

const args = process.argv.slice(2);
const days = Number(args[args.indexOf('--days') + 1]) || 7;
const json = args.includes('--json');

const [errors, jobs] = query(`
SELECT source, place, status, message, count, first_at, last_at
	FROM error_log WHERE last_at >= datetime('now', '-${days} days') ORDER BY last_at DESC;
SELECT key, value, updated_at
	FROM job_state WHERE (key LIKE '%-error' OR key = 'connection-check') AND value != '' ORDER BY updated_at DESC;
`);

if (json) {
	console.log(JSON.stringify({ days, errors, jobs }, null, '\t'));
	process.exit(0);
}

console.log(`Errors in the last ${days} days: ${errors.length} kind(s)`);
for (const e of errors) {
	console.log(`\n${e.last_at}  ×${e.count}  ${e.source}${e.status ? ` ${e.status}` : ''}  ${e.place}`);
	console.log(`  ${e.message.replace(/\n/g, '\n  ')}`);
	if (e.first_at !== e.last_at) console.log(`  first seen ${e.first_at}`);
}
console.log(jobs.length ? `\nJobs reporting a problem:` : '\nNo job reports a problem.');
for (const j of jobs) console.log(`  ${j.updated_at}  ${j.key}: ${j.value}`);
