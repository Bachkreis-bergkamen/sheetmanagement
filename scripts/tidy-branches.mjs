#!/usr/bin/env node
/**
 * Tidies this clone after pull requests are merged: fetches with --prune, deletes the local
 * branches already merged into origin/main, and forgets worktrees whose folder is gone. A branch
 * that isn't merged is only listed, never deleted; nor are main, the current branch, or a
 * branch a worktree has checked out. GitHub deletes the remote branch itself on merge.
 *
 *   node scripts/tidy-branches.mjs            tidy
 *   node scripts/tidy-branches.mjs --dry-run  only say what it would do
 */
import { execFileSync } from 'node:child_process';

const dry = process.argv.includes('--dry-run');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

git('fetch', '--prune', '--quiet');
if (!dry) git('worktree', 'prune');

const current = git('branch', '--show-current');
const inWorktrees = new Set(
	lines(git('worktree', 'list', '--porcelain'))
		.filter((l) => l.startsWith('branch '))
		.map((l) => l.replace('branch refs/heads/', ''))
);
const keep = (b) => b !== 'main' && b !== current && !inWorktrees.has(b);

const merged = lines(git('branch', '--merged', 'origin/main', '--format=%(refname:short)')).filter(keep);
for (const branch of merged) {
	if (!dry) git('branch', '-d', branch);
	console.log(`${dry ? 'Would delete' : 'Deleted'} ${branch} (merged)`);
}

const gone = lines(git('branch', '--format=%(refname:short) %(upstream:track)'))
	.filter((l) => l.endsWith('[gone]'))
	.map((l) => l.split(' ')[0])
	.filter((b) => keep(b) && !merged.includes(b));
for (const branch of gone) console.log(`Kept ${branch}: its remote branch is gone but it isn't merged into main`);

if (!merged.length && !gone.length) console.log('Nothing to tidy.');
