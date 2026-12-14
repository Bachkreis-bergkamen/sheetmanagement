# MCP server: AI assistants

Members can connect an AI assistant such as Claude to their account. The assistant then looks up pieces, concerts and dates, and with the member's permission accepts or declines dates. It uses the [Model Context Protocol](https://modelcontextprotocol.io) (MCP). The app is the MCP server, and the member signs in with OAuth 2.1 as they would anywhere else.

An assistant acts **as the member who connected it and never with more rights**. Their rights are read from "Mitglieder" on every request, the same way as for a browser session. Removing someone from the sheet cuts off their assistant at once.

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
- what the app may do: **read** always. **Answer dates and log practice time** is a tick the member can remove; without it the app can only read
- *Erlauben* or *Abbrechen*

Afterwards, **Profil → Verbundene Apps** lists every connected app with its address, its rights, when it was connected and when it was last used. *Trennen* stops that app at once.

Parent accounts (status "eltern") can't connect apps, because they only see the parents' area.

## Tools

| Tool | Needs | What it does | Arguments |
|---|---|---|---|
| `whoami` | read | The member: name, instruments, orchestras, roles, and what this connection may do | none |
| `search` | read | Pieces by title, composer, instrument, song or note, and concerts by title, place or year. Every word must match; accents and case don't matter | `query`, `limit` (1–50, default 10) |
| `get_piece` | read | One piece: composer, category, programmes, its parts with their status, the concerts it was played at | `id` |
| `list_dates` | read | Rehearsals, dress rehearsals and concerts the member sees, with their own answer | `from` (YYYY-MM-DD, default today), `days` (1–365, default 60), `type` (`probe`, `generalprobe`, `konzert`, `sonstiges`), `unanswered` |
| `get_concert` | read | One concert: date, place, orchestras, guests, programme per orchestra, its rehearsals | `id` |
| `answer_date` | write, *Anmeldungen* on | Accept, maybe or decline an upcoming date. A second answer replaces the first | `id`, `answer` (`yes`, `maybe`, `no`), `comment` (optional, ≤ 500) |
| `log_practice` | write | Adds minutes to today's practice time. Only works if the member turned practice time on | `minutes` (1–240) |

Every result is JSON with a `url` back into the app. Each tool reads the same data and runs the same checks as the matching page: a rehearsal of another orchestra that the page hides is hidden here too. The tools never reach member lists, attendance, admin pages or the sheet itself.

A connection that may only read doesn't list the write tools. If a client calls one anyway, the answer is `403 insufficient_scope`, and a client that supports it can ask the member for more.

**Example conversation:** *"Which rehearsals do I have before the Herbstkonzert, and what are we playing?"* The assistant calls `list_dates`, then `get_concert`, and answers with dates and the programme. *"Say yes to all of them"* leads to one `answer_date` per rehearsal, which the assistant should confirm with the member first.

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

- **No more than the member.** The access token carries only the email. Rights, orchestras and the parent-account check come from the sheet on each request.
- **Visible and revocable.** Every connection is listed on /profil. *Trennen*, `/oauth/revoke`, a new `SESSION_SECRET`, turning the feature off, or deleting the member all end it at once.
- **Data export and deletion.** *Meine Daten herunterladen* includes the connected apps (name, address, rights, dates; the key only as "stored as a checksum"). *Mitglied löschen* deletes them.
- **Rate limits.** 20 registrations per hour and 60 token requests per 10 minutes per address.
- **The consent page** can't be framed (`frame-ancestors 'none'`). Its form has SvelteKit's origin check, and it redirects only to an address the client registered.
- **What leaves the app:** whatever the tools return goes to the assistant's provider. That's why the feature is opt-in.

One technical detail: SvelteKit refuses form-encoded POSTs without the app's own `Origin`, and that's exactly what OAuth token requests are. The worker entry ([`src/worker/oauth-forms.ts`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/src/worker/oauth-forms.ts)) relabels the body of `/oauth/token` and `/oauth/revoke` only, and those two endpoints read no cookies.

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

To try it locally: add `mcp` to `FEATURES_ON` in `.dev.vars.demo`, run `pnpm dev:demo`, and connect a client to `http://localhost:5173/mcp`. In the demo you're signed in as whichever demo user the banner shows.
