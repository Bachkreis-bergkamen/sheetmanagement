# Configuration

## On the settings page (no code)

Name, logo, accent colour, the look (*bold*: condensed headings and the logo behind the greeting; or *plain*) and the features in use can be changed by an admin on **/einstellungen**. They're saved in the app's database and win over the variables below, which win over the preset; an empty field falls back.

## Variables

Set with `pnpm secret <NAME>`, or in `.dev.vars` locally. The full list is in [`.dev.vars.example`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/.dev.vars.example).

| Variable | What |
|---|---|
| `ORCHESTRA_NAME`, `ORCHESTRA_SHORT_NAME` | The orchestra's name |
| `ORCHESTRA_ACCENT` | Accent colour `#rrggbb`; shades for light and dark are derived so text stays readable, `/einstellungen/status` shows their contrast |
| `ORCHESTRA_LOGO` | A file in `static/` or an https link; replaces `static/logo.png` |
| `ORCHESTRA_LINKS` | Footer links: `"Website https://…; Instagram https://…"` |
| `CONTACT_EMAIL`, `MEMBERSHIP_EMAIL` | Where messages and membership applications from the website's forms go ([[API]]). Default: `LEGAL_EMAIL`, else the connected mail account |
| `FEATURES_OFF` | Features not used, e.g. `"leihmaterial, gema"` |
| `FEATURES_ON` | Opt-in features, e.g. `"karten, mcp"` |

## Features that can be turned off

Rented music, the GEMA list, attendance, sign-ups, wishes, the calendar feed, saving parts offline, the seasonal drawings and trips (`fahrten`): with `features` in the preset or `FEATURES_OFF`. Their pages and menu entries go away.

Two features are **off until a deployment turns them on**, with `FEATURES_ON` or the preset, because they reach beyond the orchestra: concert tickets (`karten`, see `docs/tickets-plan.md`) and AI assistants over MCP (`mcp`, see [[MCP]]). /einstellungen can turn them off again, but not on.

For trips, `adultOrchestras` in the preset names the orchestras of grown-ups (the Bachkreis: `['EO']`). Members of none of them, like members with a parent account, count as young: they sign up as musicians only and for the whole trip. Without it, only members with a parent account count as young.

## Presets: instruments, file names, calendar keywords

Everything else orchestra-specific lives in [`src/lib/config/`](https://github.com/Bachkreis-bergkamen/sheetmanagement/tree/main/src/lib/config):

- **Instruments:** names, display order, alternative spellings
- **Naming rules:** how part files are named (separator, status words like `FEHLT`, the `@` prefix for scores)
- **Event keywords:** which calendar titles count as concert, rehearsal or dress rehearsal. A title without such a word can still be one: whoever plans dates picks the type on the date's page ("Bearbeiten"), and the app keeps it on the calendar event

Copy `presets/bachkreis.ts`, adjust it, and select your preset in `config/index.ts`.

## Language

German by default; English with `APP_LANGUAGE=en` when building. One language per deployment: the texts are in `src/lib/i18n/de/` and `en/`, and the type checker makes sure both have every text. Tab and column names (in the download and in messages) follow the language too, so **don't switch the language of a deployment that already has data**. Instrument names come from the preset and can be renamed on /einstellungen.

## Optional data areas

"Hinweise" (notes on pieces) and "Probennotizen" (notes after a rehearsal) are created by the first note, or by /einstellungen/daten. "Stimmenzuteilung" (who plays which part instead of their own: Wer is a member's e-mail or an instrument, Spielt the part, Stück and Konzert empty for every piece and always) is created by the first assignment on a piece's page. "Komponist (voll)" in "Stücke" holds the full composer name for the GEMA list; "Online nachschlagen" on a piece's edit page fills it from Wikidata.
