## Pull requests

- Commit each finished step with a sensible message without asking first. Never commit on main: branch off the latest origin/main before the first commit.
- "PR", "ship it" or "push" means: commit, push the branch, open the pull request against main and turn on auto-merge (`gh pr merge --auto --merge`), in one go. Auto-merge is always on, without asking. Leave it off only when the person says so, or when the change still needs their decision; then say what it waits for.
- Once a pull request is merged, run `node scripts/tidy-branches.mjs` to delete the merged local branches.
- To see the live errors and failing jobs from /einstellungen/status, run `node scripts/live-errors.mjs` instead of asking for the page. Feature wishes from /wuensche become issues with `node scripts/wishes-to-issues.mjs`: show the dry run and create (`--create`) only after the person agrees, since the repository is public.
- After opening or pushing to a pull request, wait for its checks (`gh pr checks <number> --watch`) and fix what fails before saying the work is done. A failure is yours to read in the run's log (`gh run view <id> --log-failed`), not the person's to paste back.

## graphify

graphify builds a local map of the code: what imports, calls and contains what. It lives in `graphify-out/`, which is not committed (the graph alone is about 17 MB and is rewritten on every build).

- Use it for connections: `graphify explain "<function or file>"` (who uses it, what it uses), `graphify affected "<function>"` before changing something widely used, `graphify path "<A>" "<B>"`.
- Use plain search for a known word, text or file name. `graphify query "<question>"` matches names, not meaning, so it can miss the right file: when its answer looks off, search instead of asking it again.
- The code is the truth, the graph only a pointer: read the lines before changing them.
- Before the first use in a session, and after larger changes, run `graphify update .` (10 to 25 seconds, no API cost). It also builds a missing graph.
- If the command is missing, carry on with plain search and say so once (install: `uv tool install graphifyy`).
