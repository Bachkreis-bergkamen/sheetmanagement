# Testing

What is tested where, and how a new test should look. Two layers: **unit tests** (Vitest, about
2,100 cases in 220 files, under a minute) for the logic, and **end-to-end tests** (Playwright,
about 60 tests in 6 specs) for what a click saves on a real page. There is no third layer in
between on purpose: the route files (`+page.server.ts`) are kept thin and hand their work to
`src/lib`, where the unit tests reach it; the end-to-end tests cover the wiring.

```bash
pnpm test                               # all unit tests
pnpm exec vitest src/lib/trips          # one area, re-run on save
pnpm test:coverage                      # the unit tests, with coverage in coverage/index.html
pnpm test:e2e                           # the end-to-end tests against the demo
pnpm test:e2e e2e/flows.spec.ts -g poll # one spec, tests whose name matches
```

## Which layer

| The change is in … | Test it with … | Where |
| --- | --- | --- |
| Parsing, rules, calculations (part names, seating, trip plans, drills) | unit test, table-driven (`it.each`) with real inputs | next to the file: `foo.ts` → `foo.test.ts` |
| A form's fields → a value or an error | unit test with `formData()` | next to the parser |
| A store (D1 / memory) | contract test with `describeStore()` | `src/lib/server/*-store.test.ts` |
| Server code that calls Google, KV, mail | unit test with `vi.mock` on the module boundary (`./env.ts`, `./db/index.ts`, `./services.ts`) | `src/lib/server/` |
| A Svelte 5 class with runes (`*.svelte.ts`) | unit test named `*.svelte.test.ts` | next to the file |
| A flow across pages, who may see what, accessibility | end-to-end test on the demo | `e2e/` |

When in doubt, the lower layer: a unit test runs in milliseconds and says exactly what broke. An
end-to-end test is worth it when the risk is in the wiring (a form posts to the wrong action, a
page leaks data, a button can't be reached by keyboard).

### End-to-end specs

| Spec | What it holds |
| --- | --- |
| `pages.spec.ts` | each page opens, shows its main content and passes axe; also on a phone |
| `flows.spec.ts` | what members and the orga team do every week, one test per flow |
| `practice.spec.ts` | the practice viewer: drawing, zoom, tools, concert mode; also by touch |
| `access.spec.ts` | a parent's account gets no member data, also through `__data.json` |
| `install.spec.ts` | installing on the home screen, per device and browser |
| `recording-loop.spec.ts` | practising with a Hörbeispiel: slower, a passage in a loop, against a stand-in for YouTube's player; tapping a part's lines along, and the bar that then follows |
| `website-stories.spec.ts` | a memory from the website is corrected, approved and then public; the donation project |
| `newcomers.spec.ts` | a request from the website becomes an invitation with everything filled in |
| `together.spec.ts` | the cat, the forest, recordings from the section, buddies, and the audience's favourite after a concert |
| `new-piece.spec.ts` | a new piece from its name alone, one entered by hand, and missing details confirmed one by one |
| `part-uploads.spec.ts` | a member uploads photos of a missing part; it is confirmed into the archive, or declined with a reason |
| `my-year.spec.ts` | a member's own look back, and the year as a story up to its picture |
| `concert-day.spec.ts` | the start page on a concert's day: the stations, and packing that is remembered |
| `sectionals.spec.ts` | a member proposes a sectional to their own section, picks a date, and only that section has it in the calendar |
| `stand-ins.spec.ts` | someone helping out opens their link: this concert, their own parts and nothing else |
| `orchestra-switch.spec.ts` | many members change orchestra at once, with preview and undo |
| `rehearsal-asks.spec.ts` | "Bitte proben" from Meine Noten to the rehearsal plan, counted without names |
| `start-memories.spec.ts` | the start page's "Wie war's?" after a concert and "Heute vor 20 Jahren" |
| `tour.spec.ts` | the first-run tour: the short start, the full guide, skipping |

Every test starts with `resetDemo(page, role)`, so tests never depend on each other. Each
Playwright worker has a demo server of its own. On a pull request CI runs only the specs the change
can reach (`.github/scripts/e2e-specs.mjs`): it finds the pages a spec opens by address; a page a spec
only reaches by clicking belongs in its `ROUTES`. A pull request merges only once these tests are
green too (the job "Check, test and build" waits for them).

A test that passes only on the second try is a bug to fix. The usual causes: reloading before
something is saved (wait for the response), clicking before the next page is there (wait for its
address), measuring while the page still moves (measure once, in one `page.evaluate`).

## How a test should look

- **The name says what the app does**, as a sentence a musician could check: `'lends an available
  instrument once, and again only after it is back'`, not `'lend() works'`. Names are English;
  German words from the app (Besetzung, Kummerkasten) stay German.
- **One behaviour per test.** Several `expect`s are fine when they check the same behaviour.
- **Real inputs in tables.** For parsers, the cases are file names and texts that really occurred;
  a new bug becomes a new row with its issue number in a comment.
- **Comments say why**, not what: the reason a case exists (`// An empty address would match every
  row (#467).`), not a narration of the code.
- **No real waiting.** A test never sits out a timeout: pass `now` where the code takes it, or use
  `vi.useFakeTimers()` (see `pastKvGap` in `cache.test.ts`).
- **No network, no Google.** Mock the module that talks to the outside, not `fetch` deep inside.
- **Sample people are fictional**: `mia@example.org`, `Mia Beispiel`.

## Shared helpers

Test helpers live in `src/lib/testing/`, not copied into each file:

- `formData(fields)` — the `FormData` a form sends; an object (`{ groups: ['a', 'b'] }` sends the
  field twice) or `[name, value]` pairs when order matters.
- `fakeSheet()` — the orchestra's tables in memory, in place of `server/sheet-writes.ts`
  (`vi.mock('./sheet-writes.ts', () => sheet.module)`); tabs are lists of rows to set and check.
- `describeStore(name, { sql, memory }, (make) => …)` — runs the same tests against the SQL store
  on an in-memory SQLite and against the memory store the demo uses. Both must behave alike.

For end-to-end tests: `resetDemo`, `open` and `expectAccessible` from `e2e/demo.ts`.

A helper goes into `src/lib/testing/` once a second test file needs it.

## Coverage

`pnpm test:coverage` measures which lines of `src/lib` and `src/worker` the unit tests run
(Svelte components, routes and texts are left out; see `vite.config.ts`). Open
`coverage/index.html` and sort by uncovered lines. No threshold is enforced, by choice: the number
is for finding untested logic, not a goal of its own.

As of December 2026: 80 % of lines, 73 % of branches. The logic is well covered (music 95 %,
repertoire 98 %, trips 97 %, practice 90 %); the gaps are in `src/lib/server` (69 %), in the files
that tie Google, D1 and mail together. Where a mistake costs most, those now have tests of their own:
sign-in and rights (`auth/access.test.ts`, 91 %), deleting a member (`erase-member.test.ts`,
100 %), part assignments (65 %) and reports and wishes (63 %). So do the modules every page's data
comes through: `repertoire.ts`, `sheet-writes.ts`, `env.ts` and `todo.ts`. Next in line by uncovered
lines: `server/album.ts`, `server/trips.ts`, `server/archive.ts`, `server/duties.ts`.

Drawings (`components/instrument-art.ts`, `server/film-art.ts`) count as uncovered lines but
need no unit test.

## Known gaps
- **Route actions** (`+page.server.ts`) are reached only through the end-to-end tests. When one
  grows logic of its own, move that logic into `src/lib` and test it there, as `/kalender/[id]` does
  with `src/lib/server/event-page/`.
- **English texts** are checked only by the type checker (every key present), not on a page.
