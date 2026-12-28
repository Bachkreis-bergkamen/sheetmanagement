# HTTP API

The app has three kinds of addresses besides its pages:

| Kind | Who calls it | Stable? |
|---|---|---|
| [**Public**](#public-endpoints) | The orchestra's website, calendar apps, monitoring | **Yes.** Versioned, CORS open, no sign-in |
| [**MCP and OAuth**](#mcp-and-oauth) | AI assistants on a member's behalf | **Yes.** Standard protocols, see [[MCP]] |
| [**REST API for apps**](#rest-api-for-apps) | Programs on a member's behalf, with the same token | **Yes.** Versioned (`/api/v1`) |
| [**App-internal**](#app-internal-endpoints) | The app's own pages and service worker, with the session cookie | **No.** They change with the pages; listed for reference only |

The public, MCP and OAuth endpoints are described machine-readably in [`docs/openapi.yaml`](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/docs/openapi.yaml) (OpenAPI 3.1). Paste it into any OpenAPI viewer, e.g. [editor.swagger.io](https://editor.swagger.io).

Every address below is relative to the app, e.g. `https://noten.example.org/api/konzerte`.

## Public endpoints

These hold only what someone chose to make public, so any site may read them (`Access-Control-Allow-Origin: *`). JSON feeds carry a `version`: it changes only when a field is removed or changes meaning, never for new fields. Read them tolerantly.

### `GET /api/konzerte`: published concerts

The concerts an organiser published on the concert's page (box *Website*), for the orchestra's website. `upcoming` comes in date order, `past` newest first (for a Chronik). Cached for 5 minutes.

```json
{
  "version": 1,
  "orchestra": "Musterorchester",
  "upcoming": [
    {
      "id": "abc123",
      "slug": "herbstkonzert-2026",
      "title": "Herbstkonzert",
      "date": "2026-11-15",
      "dateText": "Sonntag, 15. November 2026",
      "start": "2026-11-15T17:00:00+01:00",
      "end": "2026-11-15T19:00:00+01:00",
      "allDay": false,
      "location": "Aula, Musterschule",
      "orchestras": ["EO", "A"],
      "partners": [{ "shortName": "KCH", "name": "Kammerchor Unna", "kind": "Chor" }],
      "program": [{ "title": "Eine kleine Nachtmusik", "composer": "W. A. Mozart", "orchestra": "EO" }],
      "text": { "de": "Ein Abend mit …", "en": "An evening of …" },
      "ticketNote": { "de": "Eintritt frei, Spenden erbeten" },
      "tickets": true
    }
  ],
  "past": []
}
```

| Field | Notes |
|---|---|
| `date` | `2026-11-15`, `1957-12` or `1957`: as exact as the date is known |
| `start`, `end`, `allDay` | Only for concerts still in the calendar |
| `program[].orchestra` | Our orchestra's short name, a partner's `shortName`, or `"EO, KCH"` for pieces played together |
| `organizer` | Set when another ensemble organises it. Then use its `ticketUrl`, never `/api/karten` |
| `tickets` | `true`: reserve through [`/api/karten/{id}`](#get-post-apikartenconcert-concert-tickets) |
| `text`, `ticketNote` | `{ de?, en? }` |
| `program[].about` | The background to the piece, only when the organiser ticked *Texte zu den Stücken zeigen*: `paragraphs` and `sources`, each a list of `{ text }` and `{ url, label }`. In the language it was written in |

### `GET /api/konzerte.ics`: published concerts as a calendar

The same upcoming concerts as an iCalendar file to subscribe to, e.g. linked from the website.

### `GET /api/fahrten`: published trips

The trips an organiser published on the trip's page (box *Website*). `upcoming` holds those ahead or under way in date order, `past` the others, newest first. Cached for 5 minutes, 404 while the feature *trips* is off.

```json
{
  "version": 1,
  "orchestra": "Musterorchester",
  "upcoming": [
    {
      "id": "k3x9", "slug": "italienreise-2027", "title": "Italienreise", "kind": "konzertfahrt",
      "firstDay": "2027-05-01", "lastDay": "2027-05-05", "dateText": "1.–5. Mai 2027",
      "orchestras": ["EO"],
      "text": { "de": "Fünf Tage, drei Konzerte …" },
      "concerts": [{ "id": "abc123", "slug": "konzert-in-florenz-2027", "title": "Konzert in Florenz", "date": "2027-05-02" }]
    }
  ],
  "past": []
}
```

`stops` (places with days and a position rounded to about a kilometre) is there only when the organiser chose to show the places. `concerts` lists the trip's published concerts, never those of a `probenfahrt`; each of them carries `trip: { slug, title }` in `/api/konzerte`. Participants, plan, rooms and lists are never in the feed. Photos come from `/api/fotos?fahrt=<id>`.

### `POST /api/lieblingsstueck`: the audience's favourite

From a concert's start until the end of the next day, its entry in `/api/konzerte` has `voting: { from, until }`, and the website's programme page asks for the favourite piece of the evening: `{ "concert": "<id>", "piece": "<title>", "greeting": "…" }`. Votes are only counted; members see the result on the concert's page from the day after, a greeting once someone with *programme.bearbeiten* has let it through. Only through the website's service binding.

### `GET /api/gesucht`: open seats

The instruments someone ticked under **Website → Gerade suchen wir besonders** (right *website.bearbeiten*); never worked out from the member list. An empty list means there is nothing to show. Cached for 1 minute.

```json
{ "version": 1, "orchestra": "Musterorchester", "wanted": [{ "orchestra": "EO", "instrument": "Bratsche" }] }
```

### `GET /api/offene-proben`: open rehearsals

Upcoming rehearsals someone opened on their page (right *termine.planen*), soonest first: day, place and the pieces of the rehearsal plan, never the calendar's note. Only rehearsals in which nobody but `adultOrchestras` (orchestra config) plays; one that a youth orchestra joins leaves the list by itself. Cached for 1 minute.

```json
{ "version": 1, "orchestra": "Musterorchester", "rehearsals": [{ "id": "…", "start": "2027-01-18T19:00:00+01:00", "end": "2027-01-18T21:00:00+01:00", "location": "Aula", "orchestras": ["EO"], "pieces": [{ "title": "Morgenstimmung", "composer": "Edvard Grieg" }] }] }
```

### `/api/geschichten`: memories by year

`GET` lists the memories someone approved under **Fotos → Geschichten von der Website** (right *fotos.freigeben*), earliest year first, with a picture at `/api/geschichten/<id>/klein` or `/gross`. Cached for 1 minute, 404 while the feature *album* is off. `POST` sends a new one, only through the website's service binding: year, text (20 to 2,000 characters), an optional name to show, and an optional picture made smaller in the browser, which needs `consent: true`. It waits for approval.

```json
{ "version": 1, "orchestra": "Musterorchester", "stories": [{ "id": "…", "year": 1987, "text": "Der Bus blieb stehen …", "name": "Uwe" }] }
```

### `GET /api/spendenprojekt`: what the club collects for

The one project entered under **Website → Dafür sammeln wir** (right *website.bearbeiten*), or `null`. The amount is typed in from the bank statement; no money, account or donor passes through the app. Cached for 1 minute.

```json
{ "version": 1, "orchestra": "Musterorchester", "project": { "title": { "de": "Ein Kontrabass", "en": "A double bass" }, "text": { "de": "…", "en": "…" }, "goal": 4500, "raised": 1200, "asOf": "2027-01-10" } }
```

### `POST /api/konzertmails`: emails about concerts

Only through the website's service binding. `{ email, lang }` notes an address and mails it a link to confirm; the answer is the same whether it was on the list or not. `{ do: "confirm" | "leave", token }` answers a link. The links open the website's page `/konzert-mails` (`/en/concert-emails`) with `?ja=<token>` or `?abmelden=<token>`. Addresses nobody confirms are deleted after a week, those who leave at once.

One email per concert goes out, written from what `/api/konzerte` shows, after a planner releases it on the concert's page (from four weeks before, once everyone can open the website). The job *audience* sends 15 every ten minutes and at most 300 a day, so the orchestra's Gmail account keeps room for sign-in links.

### `GET /api/fotos`: photos for the website

Photos approved and marked public on **Fotos & Eindrücke** (feature *album*), newest album first. 404 while the feature is off.

| Query | |
|---|---|
| `konzert=<id>` | Only one concert's photos (the `id` from `/api/konzerte`) |
| `fahrt=<id>` | Only one trip's photos |
| `limit=<n>` | At most *n* (default 100, at most 500) |

```json
{
  "version": 1,
  "orchestra": "Musterorchester",
  "photos": [
    {
      "id": "p1",
      "caption": "Generalprobe",
      "credit": "Mia Beispiel",
      "width": 1600,
      "height": 1067,
      "thumbnail": "https://…/api/fotos/p1/klein",
      "image": "https://…/api/fotos/p1/gross",
      "album": { "kind": "konzert", "title": "Herbstkonzert", "date": "2026-11-15", "event": "abc123" }
    }
  ]
}
```

`album.kind` is `konzert`, `fahrt` or `sonstiges`. `album.event` is a concert's `id` from `/api/konzerte`, and `album.trip` a trip's.

### `GET /api/fotos/{id}/{size}`: one image

`size` is `klein` (thumbnail) or `gross`. Anyone can load a photo approved for the website. Other photos load only for members who can see them in the album. Everything else answers 404, so nobody can learn which ids exist.

### `GET`, `PUT`, `POST /api/website-texte`: the website's texts

`GET` returns the texts someone changed on **Website** (right *website.bearbeiten*); everything else stays as the website has it. Cached for 1 minute.

`photos` holds the album photos chosen for places on the website, by place: only photos that are public now and say who took them. The image is at `/api/fotos/{id}/gross`; `de` and `en` say what it shows, `focus` (`center`, `top`, `bottom`, `left`, `right`) what stays in view when it is cropped.

```json
{ "version": 1, "outline": "3f9a…", "texts": { "orchester.pathLead": { "de": "…", "en": "…" } },
  "photos": { "start.band": { "id": "p1", "credit": "Mia Beispiel", "width": 1600, "height": 1067, "de": "Das ganze Orchester", "en": "The whole orchestra", "focus": "center" } } }
```

`outline` is the `revision` of the last outline the website sent, `null` before the first. When it differs from the website's own, the website sends its texts with `PUT`, so editors see them:

```json
{ "revision": "3f9a…", "url": "https://example.org", "pages": [{ "id": "orchester", "title": "Orchester", "texts": [{ "key": "orchester.pathLead", "de": "…", "en": "…" }], "photos": [{ "key": "start.band", "label": "Das ganze Orchester" }] }] }
```

`url` (optional) is the website's address. With it, **Website** shows the website in a frame, where editors click what they want to change. The website has to allow that (`frame-ancestors`) and to answer the editor's messages; they are listed in the website's `src/lib/live/editor.ts`.

`programme` (optional) is the address of a concert's programme for the phone, with `{slug}` for the concert's `slug`. The Programmheft then prints a QR code to it. Send it only once guests can open the website.

A website behind a preview password can let the frame in: its address carries `?bearbeiten=<pass>`, and `POST` with `{ "pass": "…" }` answers 204 while that pass is good (10 minutes), else 403.

`PUT` and `POST` work only from Worker to Worker, through a service binding in the same Cloudflare account; from the internet they answer 403.

### `GET`, `POST /api/karten/{concert}`: concert tickets

Feature *tickets* (opt-in, see `docs/tickets-plan.md`). 404 while off, or when the concert has no open sale.

**GET** returns the sale and nothing about buyers. It's cached for 10 seconds because `left` changes with every order.

```json
{
  "concertId": "abc123", "title": "Herbstkonzert", "dateText": "Sonntag, 15. November 2026",
  "start": "2026-11-15T17:00:00+01:00", "location": "Aula",
  "state": "open", "seating": "free", "left": 112, "maxPerOrder": 8,
  "onlineUntil": "2026-11-15T12:00:00+01:00",
  "prices": [{ "type": "voll", "label": "Erwachsene", "cents": 1200, "feeCents": 50, "onlineCents": 1250 }],
  "onlineFee": { "percent": 0, "cents": 50 },
  "partners": [{ "name": "Kammerchor Unna", "kind": "Chor" }]
}
```

`state` is `open`, `closed`, `ended` or `soldout`.

**POST** makes a reservation that is paid at the Abendkasse and confirmed by email:

```json
{ "name": "Erika Mustermann", "email": "erika@example.org", "tickets": { "voll": 2 } }
```

| Answer | |
|---|---|
| `200 { ok: true, orderId, path, url, mailed }` | Reserved. `url` is the buyer's ticket page |
| `400 { ok: false, problem, message }` | `problem` is `empty`, `tooMany`, `unknownType`, `name`, `email` or `count`. `message` is ready to show |
| `404` / `409` | No sale, or `closed`, `ended`, `soldout`, `full` |
| `429` | Too many orders from one address, buyer or concert in an hour |

### `POST /api/nachricht`: a message from the website

For the forms on the orchestra's website. The app mails the message to the orchestra, with the visitor's address as the reply address, and stores nothing. The recipient is set in the app (`CONTACT_EMAIL`, `MEMBERSHIP_EMAIL`), never by the caller. The visitor gets no copy, so the form can't be used to mail strangers. Needs a connected mail account. Call it from the website's server; there are no CORS headers.

```json
{ "topic": "kontakt", "name": "Erika Mustermann", "email": "erika@example.org", "subject": "Austausch", "message": "Hallo …" }
```

`topic` is `kontakt` (default) or `mitgliedschaft`. The subject takes up to 150 characters, the message up to 5000. Never write bank details into the message.

`pdf` (optional, base64, up to 200,000 characters) is a membership application with bank details, locked with a password by the website. It's only taken with `mitgliedschaft`, only through a service binding (Worker to Worker, never from the internet), and only if the PDF is encrypted.

| Answer | |
|---|---|
| `200 { ok: true }` | Mailed |
| `400 { ok: false, problem, message }` | `problem` is `name`, `email`, `message` or `file` |
| `429` | `rate`: more than 6 an hour from one address or sender, or 60 in all |
| `503` | `unavailable`: no mail account connected, or sending failed. Show the visitor an email address instead |

### `GET /kalender/{token}.ics`: a member's personal calendar

The feed a member creates under **Profil → Termine im eigenen Kalender**. The token in the address is the key, and it ends when the member makes a new link or revokes it. It's not for websites; it's listed here because calendar apps call it without a session.

### `GET /api/health`: uptime check

`{ "ok": true }`. It doesn't touch Google, so it answers even while Google is slow.

## MCP and OAuth

AI assistants reach the app through `POST /mcp`. They sign in through the OAuth 2.1 endpoints under `/oauth/` and the discovery documents under `/.well-known/`. Setup, tools, token lifetimes and security are on [[MCP]].

| Address | |
|---|---|
| `POST /mcp` | MCP (JSON-RPC 2.0, Streamable HTTP, stateless) with `Authorization: Bearer …` |
| `GET /.well-known/oauth-protected-resource/mcp` | RFC 9728 resource metadata |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 server metadata |
| `POST /oauth/register` | RFC 7591 dynamic client registration |
| `GET /oauth/authorize` | Consent page |
| `POST /oauth/token` | Tokens |
| `POST /oauth/revoke` | RFC 7009 revocation |

## REST API for apps

The MCP tools as plain HTTP, for scripts and programs that don't speak MCP. Same feature switch (*mcp*), same OAuth token, same rights: the program acts as the member who connected it and never with more, and it can do **everything the member can do in the app** through `read_page` and `submit_form`. See [[MCP]] for the tools and what no app may do.

| Request | What |
|---|---|
| `GET /api/v1` | The tools this token may call, with their `inputSchema`, `method` and `url` |
| `GET /api/v1/{tool}?…` | A tool that only reads, arguments in the query. Numbers and `true`/`false` are read by the schema |
| `POST /api/v1/{tool}` | Any tool, arguments as a JSON object (an empty body for none; read as JSON whatever its content type). Needs the `write` scope for a tool that changes data |

Every request needs `Authorization: Bearer <access token>`. Get one with the OAuth flow on [[MCP]] (`/oauth/register`, `/oauth/authorize` with PKCE, `/oauth/token`); a desktop or command-line program can use a loopback redirect such as `http://127.0.0.1:8765/callback`.

```sh
# Which trips are there?
curl -H "Authorization: Bearer $TOKEN" "https://noten.example.org/api/v1/read_page?path=/fahrten/abc&forms=true"

# Lend an instrument (organiser with instrumente.verwalten)
curl -X POST -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"path":"/leihinstrumente/g1","action":"lend","fields":{"email":"anna@example.org","from":"2026-12-14"}}' \
  https://noten.example.org/api/v1/submit_form
```

| Answer | |
|---|---|
| `200` | The tool's result, as MCP's `structuredContent` |
| `400 { error: "invalid_request", message }` | Wrong arguments, or the page refused (`message` is the page's own text) |
| `401` | No valid token. `WWW-Authenticate` names the resource metadata, as for `/mcp` |
| `403` | The member may not; `insufficient_scope` on a read-only connection; or something no app may do |
| `404` | No such tool, or the feature is off |

The token works on `/mcp` and `/api/v1` only. A page, form action or file called directly with it answers `403`: the tools reach them for the program and withhold what is a key in itself (access, invitation and calendar-feed links). `read_page` also reads text files and JSON endpoints, e.g. a trip's list as CSV (`/fahrten/{id}/auswertung/{liste}.csv`) or the member's data export (`/profil/daten.json`). Binary files such as a part's PDF stay in the browser.

## App-internal endpoints

These serve the app's own pages. They need the **session cookie** of a signed-in member (except where noted) and **change without notice**. To build something on the members' data, use [[MCP]] or the [REST API](#rest-api-for-apps) instead: they are stable, scoped to one member and revocable.

### For every signed-in member

| Method and address | What |
|---|---|
| `GET /api/suche` | Every piece and concert, and what the app can do, for the quick search (Ctrl+K) |
| `GET /api/noten/{fileId}` | One part's PDF from the archive, fetched by the service account |
| `GET /api/hoerbeispiel/{fileId}` | An audio file of a piece's folder, with `Range` support |
| `GET /api/offline` | What the service worker keeps offline (feature *offline*) |
| `GET /api/portraet`, `GET /api/filmbild` | Composer portraits and film stills for the piece pages |
| `POST /api/meldungen` | A problem report about a piece or part |
| `POST /api/stimmen/hochgeladen` | A part the archive lacks, as a PDF (`stueck`, `instrument`, `nummer`, `hinweis` in the address); it waits on `/meldungen` until confirmed |
| `GET`, `DELETE /api/stimmen/hochgeladen/{id}` | The waiting PDF, for its sender and the librarians; its sender takes it back |
| `POST`, `DELETE /api/push`, `POST /api/push/test` | This device's notifications |
| `POST /api/ueben` | Practice seconds from the viewer (only with practice time on) |
| `GET`, `PUT /api/ueben/notizen` | The member's own marks in their parts |
| `POST`, `DELETE /api/ueben/notizen/teilen`, `POST /api/ueben/notizen/angebot` | Offering marks to the section, answering an offer |
| `POST /api/ueben/runde`, `/tage`, `/fortschritt`, `/teilen` | The Übebereich (feature *drills*) |
| `GET /profil/daten.json` | *Meine Daten herunterladen*: everything the app keeps about the member (Art. 15 GDPR) |

### For those with a right

| Method and address | Right |
|---|---|
| `GET /api/orte?q=` | `termine.planen` or `archiv.bearbeiten`: place suggestions |
| `GET /api/werke?titel=&komponist=` | `stuecke.bearbeiten` or `archiv.bearbeiten`: a work's catalogue number, duration and epoch from IMSLP |
| `GET /api/aufnahmen?titel=&komponist=&arrangeur=` | `stuecke.bearbeiten` or `archiv.bearbeiten`: up to three recordings of a piece on YouTube with their lengths; 429 once the day's 100 searches are used up |
| `GET /api/ueben/imslp?suche=` | members: works on IMSLP by free words, 15 a minute |
| `GET /api/imslp?stueck=`, `GET /api/youtube/{id}` | `stuecke.bearbeiten`: missing parts on IMSLP, a video's length |
| `GET /kalender/{id}/musikfolge.csv` | `programme.bearbeiten`: the GEMA music list |
| `GET /kalender/{id}/karten/gaeste.csv`, `GET`, `POST /api/einlass/{concert}` | `karten.verwalten`: guest list, the door app |
| `GET /fahrten/{id}/auswertung/{liste}.csv` | Those who may read the trip's lists |
| `GET /api/daten` | `mitglieder.verwalten`: *Alles herunterladen*, every tab and the other backed-up tables as JSON |

### Without a session

| Method and address | What |
|---|---|
| `POST /api/csp` | The browser's reports of blocked scripts |
| `POST /api/fehler`, `/api/tempo`, `/api/seitenaufruf` | Error reports, speed samples and page counts from the app (members) |
| `GET /api/warm` | Fills the caches after a deploy. Reports only what loaded |
| `POST /api/jobs` | The Cron Trigger only. Anyone else gets 403 |

## Errors

Public and internal endpoints answer with plain HTTP status codes: `401` not signed in, `403` missing right, `404` unknown or the feature is off, `429` rate limit, `503` Google unreachable. JSON endpoints add a German `message` where a person may see it. The OAuth endpoints use the standard `{ "error", "error_description" }`, and `/mcp` uses JSON-RPC errors inside a `200`, with tool errors as `isError: true` results.
