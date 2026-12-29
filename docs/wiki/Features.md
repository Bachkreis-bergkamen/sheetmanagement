# Features

Each feature an orchestra doesn't use can be turned off; see [[Configuration]].

## For members

**Overview.** The next rehearsal with what's rehearsed and the notes from the last one, the next concert with its programme, and whatever is waiting for an answer.

**A tour for new members.** On the first visit members choose how much they want explained: a *quick start* through the four main places, or a *full guide* that starts with the text size and says where to tap. Either can be stopped at any time and taken again from the profile.

**My parts.** Each member's own parts, in programme order, for the next concert or any rehearsal. *Concert mode* shows them one after another full screen, *As one PDF* puts them in one file, *Save offline* keeps them for halls without reception. Notes for the member's section or instrument show next to the part. Where their own part is missing, a part that can stand in for it is offered ("Violin III for viola"); it goes into the PDF and the concert mode only if they choose so.

<img src="https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/phone-my-parts.png" width="300" alt="My parts on a phone">

**Calendar and sign-ups.** Rehearsals and concerts from Google Calendar. "I'm coming", "Maybe" or "I can't" in one tap, with a +1 for concerts. Reminders about unanswered dates by push notification or email, and a message to everyone who said yes when a date moves or is called off.

**Practice.** A metronome, a tuner and a drone next to the part. A bar can run along in the music while a recording plays, once one member has tapped the part's lines along to it. A private *practice list*: pieces marked on “My parts” wait on top of the practice area until they’re ticked off. With *section recordings* a member plays a difficult passage, and the others with the same part practise along, slower or in a loop. Those who like plant their practice tree in the *orchestra's forest*, which grows towards the next concert without names or numbers per person. A cat sits at the tree. A *random piece* mode opens one part after another from the archive, for sight-reading.

**Buddies.** On `/patenschaften` members offer to look after someone new; those who manage the members bring two together, the best match suggested first. The new member sees their buddy on the start page. It ends by itself after 120 days.

**Favourite of the evening.** After a published concert the audience chooses its favourite piece on the website's programme page and may leave a greeting. Members see the result on the concert's page the next day, greetings once an organiser has let them through.

**Inviting an audience.** Once a concert is published, members send friends and family a picture in the look of its poster with a ready text, from the phone's share sheet. The picture is drawn on their device.

**Personal calendar feed.** A private `.ics` link on the profile page with the orchestra's dates, the member's own answer and what's rehearsed; it can be renewed or revoked.

**My data.** Every member can download what the app keeps about them as JSON (GDPR Art. 15).

## For organisers

**Dashboard.** `/verwaltung` opens with what is waiting, the next rehearsal and concert with their answers and tools (programme, rehearsal plan, seating, duties, tickets, attendance), shortcuts for what is added most often, and every area below. Open piece wishes don't count as waiting; they're a link beside the next concert's programme. Everyone sees only what their rights allow. The logic is in `src/lib/server/organise.ts`.

**Library.** The Drive archive as a searchable list. Where parts are missing, a bar shows how much of the instrumentation is there, in percent; a missing score is marked on its own. One page per piece with all parts, duration, publisher, composer portrait, rented music and notes. A background check flags parts that are missing, empty or much shorter than the others (*Missing parts*); it never renames a file by itself. The librarian gives gaps a priority and someone to scan them, one part or a whole piece at once; that person gets a push notification and sees them under *Waiting for you*. Crooked or turned scans are straightened for a whole piece in one go and bad ones cleaned (specks, grey veils and copier edges away, notes solid black), with a preview first; a page can also be cropped and turned by hand; the originals are kept in Drive and come back with one click. Members upload a part the archive lacks as a PDF or photos; it goes in once a librarian has confirmed it. Where only the score is there, the librarian cuts the part out of it: a tap on the instrument’s staff, a look through the lines, and the app sets them onto pages of their own.

![A piece](https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/piece.png)

**Programmes and rehearsal plans.** Which pieces are played at which concert and rehearsed at which rehearsal.

![A concert](https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/concert.png)

**Notes from rehearsals.** On a piece: cuts, repeats and bowings agreed in rehearsal, for one section or instrument and one concert. After a rehearsal: what was rehearsed, what to practise, what comes next. Members see them where they need them.

**Attendance**, **rented music** with due dates and reminders, the **GEMA list** (German performing-rights reporting) with full composer names from Wikidata, **wishes** for pieces and **reports** of problems with parts.

**History.** Every past concert by decade with its programme; first performances marked; most played pieces and composers; pieces not played for ten years or never. A printable **season report** for the annual meeting.

![History](https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/history.png)

**Your year.** Each member’s own look back: concerts, rehearsals, pieces, what was new and, if turned on, practice time. Offered on the start page around New Year, always in the profile. Nobody else sees it and nothing extra is stored.

**Settings.** One page with three sections: the orchestra (name, logo, colour, features), the data, and the status. The status (`/einstellungen/status`) checks every connection (Drive, Calendar, the database, Gmail, push), shows when each background job last ran and can start one by hand. What needs a look comes first; everything that works is folded into one line.

![Status](https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/status.png)

## Under the hood

- SvelteKit on Cloudflare Workers; Google APIs called with plain `fetch`
- Light and dark mode, the orchestra's own accent colour, WCAG AA checked in CI
- German or English, one language per deployment
- Installable as an app; a service worker keeps pages and parts offline
