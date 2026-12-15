## Pull requests

- Commit each finished step with a sensible message without asking first. Never commit on main: branch off the latest origin/main before the first commit.
- "PR", "ship it" or "push" means: commit, push the branch and open the pull request against main, in one go. Turn on auto-merge (`gh pr merge --auto --merge`) only when asked for it.
- Once a pull request is merged, run `node scripts/tidy-branches.mjs` to delete the merged local branches.
- To see the live errors and failing jobs from /einstellungen/status, run `node scripts/live-errors.mjs` instead of asking for the page. Feature wishes from /wuensche become issues with `node scripts/wishes-to-issues.mjs`: show the dry run and create (`--create`) only after the person agrees, since the repository is public.
- After opening or pushing to a pull request, wait for its checks (`gh pr checks <number> --watch`) and fix what fails before saying the work is done. A failure is yours to read in the run's log (`gh run view <id> --log-failed`), not the person's to paste back.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
