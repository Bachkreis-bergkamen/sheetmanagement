# Architecture

For developers: how the parts fit together and where to change what. Setup and rules for pull requests are in [CONTRIBUTING.md](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/CONTRIBUTING.md).

## The big picture

```mermaid
flowchart LR
  B[Browser<br>+ service worker] --> W[Cloudflare Worker<br>SvelteKit]
  C[Cron Trigger<br>every 10 min] --> W
  W --> D[(D1<br>the orchestra's data)]
  W --> K[(KV<br>cache)]
  W --> R[(R2<br>photos)]
  W --> L[Durable Object<br>write lock]
  W --> G[Google<br>Drive, Calendar, Gmail]
```

| Where | What | Notes |
|---|---|---|
| Google Drive | The sheet music | The source of truth for parts; the app reads file names |
| Google Calendar | Rehearsals and concerts | |
| D1 | Everything people maintain, and what the app writes itself | Schema in `migrations/`, access through `src/lib/server/db/` |
| KV | The index of the Drive archive and other slow reads | Can be deleted at any time; it's rebuilt |
| R2 | The album's photos | Optional |
| Durable Object | Lets read-modify-writes take turns | Stores nothing |

## A request

1. **`src/hooks.server.ts`** loads the settings, works out who is asking, and checks access.
2. **`src/lib/pages.ts`** says for each route which feature and which rights it needs. `handle` enforces it for loads, form actions and endpoints alike. A new route needs an entry there. Why it works this way: [ADR 0001](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/adr/0001-page-access-in-handle.md).
3. **The route** (`+page.server.ts`) reads the request and calls one function in `src/lib`.
4. **`src/lib/server/`** talks to D1, KV and Google. Pure logic lives next to it in `src/lib/<area>/`, without server imports, so it's quick to test.

A route checks only what depends on the record itself, such as "is this trip open to this member?".

## Where things are

| Folder | What |
|---|---|
| `src/routes/` | Pages and endpoints, with German addresses |
| `src/lib/<area>/` | The logic of one area: `music`, `signups`, `trips`, `lending` … |
| `src/lib/server/` | Stores, Google, mail, push, sign-in |
| `src/lib/server/jobs/` | Background jobs and how often each runs |
| `src/lib/config/` | Instruments, naming rules and calendar keywords per orchestra |
| `src/lib/i18n/` | All texts, one file per area, in `de/` and `en/` |
| `src/lib/components/` | Shared Svelte components |
| `src/service-worker/` | Offline pages and parts, notifications |
| `e2e/` | Browser tests against the demo |

## Things that surprise people

- **The free plan allows 10 ms CPU per request.** Heavy work, such as merging PDFs, happens in the browser; long work is split into small steps of a job.
- **`src/lib/pages.ts` must not be imported from a component**, or the whole registry lands in the browser. The menu is built on the server.
- **"Sheet" and "tab" in the code** are from the time the data lived in a Google Sheet. The data is in D1 now; each tab became a table.
- **Every text exists twice.** German is the reference; the type checker fails when English lacks one.
- **Each page has a JavaScript budget** in `.github/js-budget.json`, checked in CI.
- **The demo keeps everything in memory.** `pnpm dev:demo` needs no accounts, and the browser tests run against it.

## Changing something

| I want to … | Start at |
|---|---|
| add a page | An entry in `src/lib/pages.ts`, a thin route, logic and a test in `src/lib` |
| store something new | A `<feature>-store.ts` in `src/lib/server/`: its tables in `SCHEMA`, a D1 version that extends `SqlTables` (`db/tables.ts`) and a memory version, tested by the same contract test. `featureStore()` (`feature-store.ts`) picks the right one and puts the demo's back on a reset. The table's name goes into one of the two lists in `backup-tables.ts` |
| store something about a member | Also add it to the data export (`src/lib/access/my-data.ts`), the deletion (`src/lib/server/erase.ts`) and the privacy policy (`src/lib/i18n/legal.*.ts`) |
| run something regularly | A job in `src/lib/server/jobs/` |
| delete something once it's old | A line in `cleanUps` in `src/lib/server/jobs/retention.ts` |
| count days ("2026-12-27" plus 7) | `src/lib/days.ts` |
| turn a feature on or off per orchestra | `src/lib/features.ts` |
| offer something to AI assistants | `src/lib/server/mcp/`; see [[MCP server\|MCP]] |

## Tests and releases

What goes in which kind of test is in [docs/testing.md](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/testing.md). Every merge into `main` is checked, deployed and smoke-tested; see [[Deploying]]. The larger decisions are recorded in [`docs/adr/`](https://github.com/Bachkreis-bergkamen/sheetmanagement/tree/main/docs/adr).
