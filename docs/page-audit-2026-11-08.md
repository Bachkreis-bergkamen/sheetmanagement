# Page audit, 8 November 2026

Step 1 of #185: every page, what it's for, who uses it and how it's reached. This was taken after #285–#287 (member places, the Verwaltung area, one settings page, Zu erledigen). The **Views** column was filled in on 24 December 2026 from the page counts (`/api/seitenaufruf`, D1 table `page_counts`), for the 30 days from 23 November to 22 December: first the views by **members**, then by **organisers** (anyone with a right to manage something). The counts hold the route and the role only, never the person. The same numbers are in the Status section of the settings ("Seitenaufrufe (30 Tage)").

Roles: **M** every member · **O** organisers with the right named · **A** admins (`mitglieder.verwalten`) · **public** without sign-in.

## Members' places

| Route | What it's for | Who | Reached from | Views (30 d) |
|---|---|---|---|---|
| `/` | Next date with answer buttons, "Meine Noten" button, what's waiting, later dates | M | Tab bar | 19 · 162 |
| `/meine-noten` | Your parts for the next concert, offline copies | M | Tab bar, start page dock | 67 · 135 |
| `/kalender` | Rehearsals and concerts, list or month | M | Tab bar | 4 · 90 |
| `/kalender/[id]` | One date: answer, place, programme, rehearsal notes; for O also the who-comes list | M | Calendar, start page | 2 · 64 |
| `/profil` | Instruments, notifications, calendar link, view and text size, data download, tour | M | Tab bar (members), avatar | 12 · 25 |
| `/stuecke` | The archive: every piece with its parts | M | Mehr, search | 1 · 105 |
| `/stuecke/[id]` | One piece: your part on top, all parts, recordings, notes, seating | M | Archive, programme, search | 0 · 209 |
| `/ueben/[id]` | Practice view of one part, with tools and marks | M | Piece page, Meine Noten | 46 · 105 |
| `/chronik` | Every concert since the start, in numbers | M | Mehr | 0 · 16 |
| `/wuensche` | Suggest pieces and ideas, +1 | M | Mehr | 0 · 23 |
| `/termine`, `/termine/[id]` | Date polls | M in the poll's groups; O `termine.planen` creates | Mehr, Zu erledigen | 0 · 5 |
| `/kummerkasten`, `/kummerkasten/[id]` | Anonymous messages to the Leitung, and its inbox | M; inbox for the Leitung | Mehr | 0 · 6 |
| `/zu-erledigen` | Everything waiting for you, one row each | M (what they may act on) | Start page row, Verwaltung | 0 · 9 |
| `/install` | Install guide for the home screen | M | Profile, tour | 0 · 2 |

## Organisers' area (Verwaltung)

| Route | What it's for | Who | Reached from | Views (30 d) |
|---|---|---|---|---|
| `/verwaltung` | Hub: Zu erledigen, then every organiser page by group | O | Tab bar (organisers) | 0 · 98 |
| `/meldungen` | Reported problems with parts | O `stuecke.bearbeiten` | Verwaltung, Zu erledigen | 0 · 4 |
| `/fehlende-stimmen` | Gaps in the archive, scan jobs | O `stuecke.bearbeiten` | Verwaltung, Zu erledigen | 0 · 9 |
| `/stuecke/angaben` | Fill in missing piece details | O `stuecke.bearbeiten` | Verwaltung | 0 · 8 |
| `/namen` | Bring file names into the convention | O `stuecke.bearbeiten` | Verwaltung | 0 · 7 |
| `/leihmaterial` | Rented music and when it's due | O `stuecke.bearbeiten` | Verwaltung, Zu erledigen | 0 · 0 |
| `/ensembles` | Choirs and orchestras we perform with | O `programme.bearbeiten` | Verwaltung | 0 · 3 |
| `/admin` | Members, groups, rights, invitations, access requests | A | Verwaltung, Zu erledigen | 0 · 10 |
| `/einstellungen` | Settings: Orchester section (name, logo, colour, look, features, privacy, instruments) | A | Verwaltung | 0 · 32 |
| `/einstellungen/tabelle` (+ `/datenbank`) | Settings: sheet set-up and the data move | A, everyone while sign-in is off | Settings sections | 0 · 14 |
| `/einstellungen/status` | Settings: connections, jobs, error log, page views | A, everyone while sign-in is off | Settings sections, notifications | 0 · 44 |

## Pages under a date or piece (organisers)

| Route | What it's for | Who | Views (30 d) |
|---|---|---|---|
| `/kalender/[id]/programm` | Edit a concert's programme | O `programme.bearbeiten` | 0 · 19 |
| `/kalender/[id]/probenplan` | Rehearsal plan for a concert | O `programme.bearbeiten` | 0 · 0 |
| `/kalender/[id]/drucken` | Print the programme and the GEMA list | O `programme.bearbeiten` | 0 · 0 |
| `/kalender/[id]/anwesenheit` | Take attendance | O `anwesenheit.erfassen` | 0 · 1 |
| `/kalender/[id]/karten` | Ticket sales and Freikarten | O | 0 · 0 |
| `/kalender/[id]/stimmensatz` | Part set for a concert | O `stuecke.bearbeiten` | 0 · 0 |
| `/stuecke/[id]/bearbeiten` | Edit a piece | O `stuecke.bearbeiten` | 0 · 41 |
| `/stuecke/[id]/stimmensatz` | Part set for a piece | O `stuecke.bearbeiten` | 0 · 1 |
| `/chronik/saison` | Season report for the annual meeting | A | 0 · 1 |
| `/einlass/[concert]` | Check-in at the door | O `karten.einlass` | 0 · 0 |

## Outside the app's navigation

| Route | What it's for | Who |
|---|---|---|
| `/anmelden`, `/auth/*`, `/zugang` | Sign-in, links, passwords, invitations, access request | public |
| `/antwort/[token]` | One-click answers from emails | public with the link |
| `/karte/[order]` | A ticket buyer's ticket | public with the link |
| `/datenschutz`, `/nutzungsbedingungen` | Legal pages | public |

## Against the goals of #185

| Goal | Now | Note |
|---|---|---|
| Parts for the next rehearsal in ≤ 2 taps | **1 tap**: "Meine Noten · instrument" in the start page dock | #214, #216 |
| Answer the next date in ≤ 2 taps | **1 tap**: answer buttons in the dock | #214, #215 |
| The start page leads with one thing | The next date first; open work is one row below it | #220, #221 |
| Members' navigation | 4 places + Mehr; Mehr has Archiv, Chronik, Wünsche, Terminumfragen, Kummerkasten | #285 |
| Organisers' work apart | One "Verwaltung" place; it's no longer in Mehr | #285 |
| Every admin setting in one place | `/einstellungen` with Orchester · Tabelle & Daten · Status | #286 |
| Overlapping to-do pages merged | `/zu-erledigen` lists all of it; Meldungen and Fehlende Stimmen stay as the place the work is done | #287 |
| No page with more than one primary button | **Done for what shows at once** (2026-11-20). Each page keeps its main action filled. Actions next to it, per-row buttons in lists (approve, scanned, set status, admit) and copy and link buttons are `secondary`. A count of 2 or more is left only where the buttons are in exclusive branches (send / add) or each sits in its own closed disclosure (`/admin`'s add forms). | |
| Forms show 2–3 fields, the rest under "Weitere Angaben" | **Done** (2026-11-20). The piece editor shows title, composer and instrumentation; the other 11 fields are under "Weitere Angaben", which says how many hold something and opens when a suggestion fills one. In "Angaben ergänzen" the field the list is about comes up top. The date form already worked this way (#179). Admin's add member shows email, name and instrument, with groups under "Weitere Angaben". | |
| Fewer top-level pages than before | Menu entries for an admin: **18 → 9** in Mehr (organiser pages moved behind one entry); top-level settings pages **3 → 1** | |

## What the counts say (23 November to 22 December 2026)

162 views by members, 1,392 by organisers. That is few, and the organisers' share probably includes much testing of the app, so read it as a first look. It can't say how many people are behind the numbers.

1. **"Mehr" pages:** members opened none of Chronik, Wünsche, Terminumfragen and Kummerkasten, and the archive once. That is too little use overall to move or drop a page for it. It is worth asking about in the test with 3 members ([ux-test-185.md](ux-test-185.md)): do they know these pages exist?
2. **The archive as a tab:** no. Members go to Meine Noten (67) and from there straight into the practice view (46); they opened no piece page.
3. **Rare organiser pages:** no views for Leihmaterial, the rehearsal plan, printing, tickets, a concert's part set and check-in at the door; one each for attendance, a piece's part set and the season report. Some are only needed around a concert, so 30 days in winter don't settle it. Leihmaterial can go furthest down in the Verwaltung hub.

Members use four things: Meine Noten, the practice view, the start page and the profile. The calendar had 4 views, perhaps because the next date can be answered on the start page.

Pages added since this audit, by members · organisers: `/ueben` 7 · 11, `/ueben/stand` 0 · 7, `/fotos` 0 · 33, `/fotos/[type]/[id]` 0 · 11, `/fahrten` 0 · 19, `/fahrten/[id]` 0 · 15, `/fotoerlaubnis` 0 · 11, `/dienste` 0 · 8, `/eltern/mitteilungen` 0 · 6, `/leihinstrumente` 0 · 5.
