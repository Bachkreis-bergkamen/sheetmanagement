# MCP server: AI assistants

Members can connect an AI assistant such as Claude to their account. The assistant can then do **everything the member can do in the app**: look up pieces, concerts and dates, sign up for a trip, take a Dienst, answer a date poll and, for organisers, lend an instrument, plan a trip's rooms or record attendance. It uses the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). The app is the MCP server, and the member signs in with OAuth 2.1 as they would anywhere else. Programs that don't speak MCP use the same tools and token through the [REST API](API#rest-api-for-apps).

An assistant acts **as the member who connected it and never with more rights**. Their rights are read from "Mitglieder" on every request, the same way as for a browser session. Removing someone from the members cuts off their assistant at once.

- [Turning it on](#turning-it-on)
- [Connecting an assistant](#connecting-an-assistant)
- [Tools](#tools)
- [How it works](#how-it-works)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)

## Turning it on

MCP is **off by default**. When it's on, what an assistant reads goes to that assistant's provider, so the orchestra has to choose it. To turn it on:

| Where | How |
|---|---|
| Deployment | `FEATURES_ON="mcp"` (also `ki` or `assistenten`), or `mcp: true` in the preset's `features` |
| Requires | Sign-in switched on, and a `SESSION_SECRET` of at least 32 characters. Tokens are signed with it, so a new secret ends every connection |
| Turn off again | On **/einstellungen → Funktionen**, or `FEATURES_OFF="mcp"`. While it's off, every MCP and OAuth address answers 404 |

You don't need an API key or a client registration. Every assistant registers itself.

## Connecting an assistant

The server address is the app's address plus `/mcp`, for example `https://noten.example.org/mcp`. Members can also find it under **Profil → Anmeldung & Sicherheit → Verbundene Apps**, with a copy button.

| Client | How |
|---|---|
| **Claude** (claude.ai, Desktop, mobile) | *Settings → Connectors → Add custom connector*, paste the address |
| **Claude Code** | `claude mcp add --transport http noten https://noten.example.org/mcp`, then `/mcp` to sign in |
| **VS Code, Cursor, others** | Add a remote / HTTP MCP server with that address. The client needs to support OAuth (most do) |

The client opens the app in the browser. If the member isn't signed in yet, they sign in as usual. After that they see the consent page:

- the app's **name**, which the app chose itself, and the **address** it will go back to, which it can't fake
- what the app may do: **read** whatever the member can see, always. **Do whatever the member may do** is a tick the member can remove; without it the app can only read
- *Erlauben* or *Abbrechen*

Afterwards, **Profil → Verbundene Apps** lists every connected app with its address, its rights, when it was connected and when it was last used. *Trennen* stops that app at once.

Parent accounts (status "eltern") can't connect apps, because they only see the parents' area.

## Tools

| Tool | Needs | What it does | Arguments |
|---|---|---|---|
| `whoami` | read | The member: name, instruments, orchestras, roles, their rights, and what this connection may do | none |
| `search` | read | Pieces by title, composer, instrument, song or note, and concerts by title, place or year. Every word must match; accents and case don't matter | `query`, `limit` (1–50, default 10) |
| `get_piece` | read | One piece: composer, category, programmes, its parts with their status, the concerts it was played at | `id` |
| `list_dates` | read | Rehearsals, dress rehearsals and concerts the member sees, with their own answer | `from` (YYYY-MM-DD, default today), `days` (1–365, default 60), `type` (`probe`, `generalprobe`, `konzert`, `sonstiges`), `unanswered` |
| `get_concert` | read | One concert: date, place, orchestras, guests, programme per orchestra, its rehearsals | `id` |
| `list_pages` | read | The areas of the app this member may open (trips, lending instruments, Dienste, polls, album, Kummerkasten, tickets, admin, …), by their rights and the parts of the app that are on | none |
| `read_page` | read | Any page as the member sees it: its data as JSON and its forms (action, fields, options, current values). Also files and endpoints, e.g. a trip's CSV lists | `path` (e.g. `/fahrten/abc`), `forms` (default false; turn on before `submit_form`) |
| `piece_gaps` | read, *stuecke.bearbeiten* | Pieces whose details have gaps, short: title, what is known, what is missing; the first page also has the archive's genres | `fields` (default composer, genre, catalogue, duration, recording; also arranger, subtitle, publisher, contents), `limit` (1–100, default 50), `offset` |
| `find_recordings` | read, *stuecke.bearbeiten*, a YouTube key | Up to three YouTube videos per piece, best first. Uses the app's 100 searches a day | `pieces` (1–10 titles or ids) |
| `title_pages` | read, *stuecke.bearbeiten*, photo storage | The next pieces without composer or arranger that have notes in the archive, up to eight, each with one picture of where the notes print them | none |
| `history` | read, *archiv.bearbeiten* | Every concert and trip in one short list: date, title, place, orchestras, how many pieces | none |
| `answer_date` | write, *Anmeldungen* on | Accept, maybe or decline an upcoming date. A second answer replaces the first | `id`, `answer` (`yes`, `maybe`, `no`), `comment` (optional, ≤ 500) |
| `log_practice` | write | Adds minutes to today's practice time. Only works if the member turned practice time on | `minutes` (1–240) |
| `submit_form` | write | Sends one of a page's forms as its button does: every change the app's pages can make | `path`, `action` (from `read_page`), `fields` (name → text, number, true/false or a list) |
| `split_sheets` | read, *archiv.bearbeiten*, Drive write access and photo storage | The next percussion files that may hold several parts in one PDF, up to eight, each with one picture of the tops of its pages | none |
| `fill_pieces` | write, *stuecke.bearbeiten* | Fills missing details of many pieces at once. Only empty fields; each call is one step that can be undone on /stuecke/komponisten for 30 days (the last ten steps are kept) | `pieces` (1–50: `piece` and the fields to fill) |
| `save_title_pages` | write, *stuecke.bearbeiten*, as above | Fills what the title pages print, only in empty fields, undone like `fill_pieces`. Marks the pieces as read | `pieces` (1–20: `piece`, and `composer`, `arranger`, `publisher`, `subtitle`, `remark`) |
| `save_concerts` | write, *archiv.bearbeiten* | Adds past concerts and fills gaps in known ones, their programmes too. Only empty fields, unless an entry says `correct` | `concerts` (1–20: `id` or a `title` and `date`, `place`, `orchestra`, `programme`, `correct`, `separate`) |
| `save_trips` | write, *fahrten.bearbeiten*, *Fahrten* on | Adds past trips and fills gaps in known ones | `trips` (1–20: `id` or `title`, `from`, `to`, `kind`, `places`, `orchestra`, `note`, `correct`, `separate`) |
| `propose_splits` | write, *archiv.bearbeiten*, as above | Saves which pages of a file are which part. Changes nothing in Drive: a person accepts each proposal on /stuecke/aufteilen | `files` (1–20: `file`, and `parts` (`part`, `pages`) with `leaveOut`, or `keep`; `unsure`, `note`) |
| `replace_file` | write, *archiv.bearbeiten*, Drive write access | Puts a better version of a PDF in its place: the first call gives an address to send the PDF to (an HTTP PUT), the second, with `uploaded`, reads the folder again. Name and links stay, and the old version can be brought back on the piece's Noten page | `piece`, `file` (id from `read_page /stuecke/{id}/noten`), `size` in bytes, then `uploaded` |

Every result is JSON with a `url` or `path` back into the app.

### Filling the pieces' gaps

`piece_gaps`, `find_recordings` and `fill_pieces` are for one long run over the archive, so they're made to cost few tokens: pieces are named by title, empty fields are left out, and one call fills up to 50 pieces. Values are checked before they're saved: a genre has to be one the archive uses, a surname becomes the composer's full name, and a YouTube video has to exist (its length is added). Only members with `stuecke.bearbeiten` see these tools.

### Reading composer and arranger from the notes

Many pieces miss only what their own notes print. As with percussion (below), the browser and the assistant share the work, on **/stuecke/angaben/titelseiten**:

1. The organiser's browser draws one picture per piece: the top of a part's first page, the top of the score's second page, and the score's whole first page.
2. The assistant reads the pictures with `title_pages` and sends what they print with `save_title_pages`. Empty fields are filled. A piece it sent isn't asked about again, since originals have no arranger.
3. Where the notes contradict the archive, nothing is changed: the assistant's remark is shown on the page beside the picture, until someone ticks it off.

### Completing the past from other sources

`history`, `save_concerts` and `save_trips` are for comparing the archive with newspapers and websites. An assistant searches the web with its own tools; the app itself looks nothing up.

- **Nothing twice.** A new concert on a day (or in a month or year) that already has one, and a trip whose days overlap another's, isn't added but comes back under `similar`. The assistant uses that id, or says `separate: true`. Pieces the archive has under a similar title come back the same way.
- **Nothing overwritten.** A filled field stays, except that a date may become more exact ("2019" → "2019-10-12"). With `correct: true`, which needs the member's yes, the old value comes back under `changed`, so it can be put back.
- **As exact as known.** The days of an old trip may be just a month or year (`1997-10`, `2001`), like a concert's date.
- **Only what is over.** A concert or trip ahead asks members to come, so people enter it themselves. What comes from the Google Calendar is changed on the concert's page.
- There is no undo step: a concert or trip added by mistake is deleted on its own page.

### Splitting piles of percussion

Percussion is often scanned as one PDF per piece. The Worker can't open PDFs, so the work is shared on **/stuecke/aufteilen**:

1. The organiser's browser draws the tops of each file's pages on one picture, where the parts' names are printed (*Seitenköpfe vorbereiten*). Files with one page are left out.
2. The assistant reads the pictures with `split_sheets` and sends its proposals with `propose_splits`. The pictures come as MCP image content, up to 600 KB per call; over the REST API they are in `pictures`, as base64.
3. The organiser checks each proposal beside its picture, changes it if needed, and accepts. The browser then cuts the file; the old one goes to Drive's bin for 30 days, or, if it belongs to another Google account, into the connected account's folder "Aussortierte Noten", since only its owner may bin it. Parts that are there already stay, unless *ersetzen* is ticked.

Pictures and proposals are deleted once a file is done. A file that changed in Drive is prepared again.

### Everything, with the member's rights

The first five tools are made for the common questions. Everything else goes through the app's own pages: `read_page` and `submit_form` call the page and its form action inside the Worker **with the connection's token instead of a session cookie**. So they pass exactly the checks the browser passes:

- the sign-in check, the parent-account rule and the per-orchestra roles (#305) in `handle`
- whether that part of the app is on (a trip page while *Fahrten* is off is a 404)
- each page's and each action's own right check, e.g. `instrumente.verwalten` for lending, `fahrten.bearbeiten` for a trip's rooms

What a page doesn't show the member, the tools don't either. A member without `instrumente.verwalten` gets "may not open" for `/leihinstrumente`, and `list_pages` doesn't offer it. A new page works the day it ships, without a new tool.

**What an app never does, whatever the member's rights:** sign in or out, set a password, create access links or calendar feeds, connect, disconnect or approve apps, answer a reminder email's link, or give anyone a way in: no invitations, new members, approved access requests or new sign-in addresses (aliases), even for an admin. Those addresses (`/anmelden`, `/zugang`, `/auth/…`, `/oauth/…`, `/antwort/…`, and the actions `password`, `link`, `feed`, `feedRevoke` and `appRevoke` on /profil and `link`, `invite`, `inviteGroup`, `inviteRevoke`, `addMember` and `approve` on /admin) answer `403` to a token, and their forms aren't listed; `editMember` refuses a new alias. Where a page shows such a link to copy (an invitation, the calendar feed), the tools return *link withheld*. The token itself opens only `/mcp` and `/api/v1`; a page called directly with it answers `403`, so nothing gets past the tools. Uploads and binary files (photos, PDFs) need the browser too.

A connection that may only read doesn't list the write tools, and every non-GET request with its token is refused. If a client calls a write tool anyway, the answer is `403 insufficient_scope`, and a client that supports it can ask the member for more.

**Example conversations:**

- *"Which rehearsals do I have before the Herbstkonzert, and what are we playing?"* → `list_dates`, then `get_concert`.
- *"Sign me up for the Probenfahrt, I'm vegetarian."* → `list_pages`, `read_page /fahrten`, `read_page /fahrten/{id}` (its sign-up form), then `submit_form` after the member confirms; then the diet on `/fahrten/{id}/listen`.
- *"Lend the 3/4 violin to Anna until summer."* (organiser with `instrumente.verwalten`) → `read_page /leihinstrumente`, `read_page /leihinstrumente/{id}`, `submit_form` with action `lend`.

The assistant should confirm every change with the member first; the server instructions tell it so.

## How it works

### Endpoints

| Address | What | Standard |
|---|---|---|
| `POST /mcp` | The MCP endpoint: one JSON-RPC message per request, one JSON answer | MCP Streamable HTTP |
| `GET /.well-known/oauth-protected-resource/mcp` | Which authorization server guards `/mcp` | RFC 9728 |
| `GET /.well-known/oauth-authorization-server` | The endpoints below, scopes, PKCE | RFC 8414 |
| `POST /oauth/register` | Dynamic client registration (JSON) | RFC 7591 |
| `GET /oauth/authorize` | The consent page (member signed in) | OAuth 2.1 |
| `POST /oauth/token` | Code → tokens, refresh → new tokens (form-encoded) | OAuth 2.1 |
| `POST /oauth/revoke` | Ends a connection with either token | RFC 7009 |

The machine-readable description is in [`docs/openapi.yaml`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/openapi.yaml).

### The sign-in, step by step

1. The client calls `/mcp` without a token and gets `401` with `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/mcp"`.
2. It reads both metadata documents and registers at `/oauth/register` with its name and `redirect_uris`. The app **stores nothing**: the client id is the name and addresses, signed.
3. It sends the member to `/oauth/authorize` with **PKCE (S256, required)**, `state` and `resource=<app>/mcp`. The member allows or cancels there.
4. The browser goes back with `code`, `state` and `iss`. The client trades the code and its `code_verifier` at `/oauth/token`.
5. It calls `/mcp` with `Authorization: Bearer <access_token>`, and refreshes when the token runs out.

### Tokens

| | Lifetime | Kept as |
|---|---|---|
| Client id | No expiry | Signed (name + redirect addresses) |
| Authorization code | 2 minutes, **once** | Signed; its id is noted when used |
| Access token | 1 hour | Signed, names its grant and the `/mcp` audience. Checked against the grant on every request |
| Refresh token | Until unused for **90 days** | Random, stored as SHA-256 in `oauth_grants`, **replaced on every use** |

If a refresh token that was already used shows up again, someone has a copy, so the whole connection ends and the member has to connect again (OAuth 2.1 §4.3.1). A client that retries a refresh after a network error ends up there too.

Redirect addresses can be `https`, `http` on `localhost`, `127.0.0.1` or `[::1]` (any port, as desktop apps pick a free one), or a reverse-domain app scheme such as `com.example.app:`.

### The MCP side

- Protocol versions `2025-11-25`, `2025-06-18` and `2025-03-26`. The client's version is used if it's one of these, otherwise the newest.
- Stateless: no `Mcp-Session-Id`, no server-sent events (`GET /mcp` answers 405), no batches. Every tool answers at once.
- Capabilities: `tools` only. Results come both as `structuredContent` and as JSON text.
- CORS is open (`*`), so browser-based clients work too. Nothing here uses cookies, so there's nothing to forge.

## Security and privacy

- **No more than the member.** The access token carries only the email. Rights, orchestras and the parent-account check come from the members on each request, and the pages run their own checks as for the browser.
- **No way in of its own.** An app can't create passwords, access links or other connections, so ending a connection ends everything it could do.
- **Visible and revocable.** Every connection is listed on /profil. *Trennen*, `/oauth/revoke`, a new `SESSION_SECRET`, turning the feature off, or deleting the member all end it at once.
- **Data export and deletion.** *Meine Daten herunterladen* includes the connected apps (name, address, rights, dates; the key only as "stored as a checksum"). *Mitglied löschen* deletes them.
- **Rate limits.** 20 registrations per hour and 60 token requests per 10 minutes per address.
- **The consent page** can't be framed (`frame-ancestors 'none'`). Its form has SvelteKit's origin check, and it redirects only to an address the client registered.
- **What leaves the app:** whatever the tools return goes to the assistant's provider. For organisers that can include member lists, sign-ups and trip lists (diet, emergency contacts). That's why the feature is opt-in.

One technical detail: SvelteKit refuses form-encoded POSTs without the app's own `Origin`, and that's exactly what OAuth token requests are. The worker entry ([`src/worker/oauth-forms.ts`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/src/worker/oauth-forms.ts)) relabels the body of `/oauth/token` and `/oauth/revoke`, which read no cookies.

## Troubleshooting

| What you see | Why |
|---|---|
| 404 on `/mcp` or `/.well-known/…` | The feature is off, sign-in is off, or `SESSION_SECRET` is missing or too short |
| "Diese App ist nicht bekannt" on the consent page | The client id was made with another `SESSION_SECRET`. Remove the server in the client and add it again |
| "Die Rücksprung-Adresse … stimmt nicht" | The client sent a `redirect_uri` it didn't register |
| `invalid_grant` "used already" | A refresh token was used twice. Connect again |
| `403` from `/mcp` | The member was removed from "Mitglieder" or is a parent account. With `insufficient_scope, scope="read write"`, the connection may only read |
| `503` from `/mcp` | The member list couldn't be read from Google just now. Try again in a minute |
| `log_practice` says practice time is off | The member turns it on under Profil → Üben & deine Daten |
| `read_page` says the member "may not open" a page | The member lacks the page's right, or a role of theirs holds only for other orchestras |
| `submit_form` says "No form action" | The action name is wrong, or that part of the app is off. `read_page` lists the page's forms |

To try it locally: add `mcp` to `FEATURES_ON` in `.dev.vars.demo`, run `pnpm dev:demo`, and connect a client to `http://localhost:5173/mcp`. In the demo you're signed in as whichever demo user the banner shows.
