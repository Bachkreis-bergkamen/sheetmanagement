---
name: Sheetmanagement
description: The player's own folder on the music stand, as a calm phone app.
colors:
  bachkreis-gold: "#e6b422"
  bachkreis-gold-deep: "#815c09"
  poster-black: "#0b0b0a"
  rehearsal-paper: "#f4f4f1"
  sheet-white: "#ffffff"
  stand-grey: "#eeede8"
  pencil-line: "#e0ded7"
  ink: "#161512"
  ink-muted: "#625e55"
  ok: "#2a7548"
  warn: "#8f5c0a"
  danger: "#b8342a"
  night-stage: "#0b0b0a"
  night-surface: "#161513"
  night-surface-raised: "#201e1b"
  night-line: "#2c2924"
  night-ink: "#f2eee4"
  night-ink-muted: "#a9a293"
  night-ok: "#4fae78"
  night-warn: "#c98a2c"
  night-danger: "#e8695c"
  night-surface-lifted: "#3a362f"
  scrim: "rgb(0 0 0 / 0.35)"
  calendar-velvet: "#8c1c2b"
  calendar-paper: "#fbf7ec"
typography:
  display:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.125rem, 1.75rem + 1.6vw, 2.875rem)"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0em"
  headline:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 2rem + 2.4vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    letterSpacing: "0.07em"
rounded:
  hair: "2px"
  xs: "6px"
  s: "8px"
  control: "12px"
  m: "14px"
  l: "20px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
components:
  button-primary:
    backgroundColor: "{colors.bachkreis-gold-deep}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-primary-touch:
    backgroundColor: "{colors.bachkreis-gold-deep}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.stand-grey}"
  button-small:
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  card:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.l}"
    padding: "24px"
  switcher-card:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.l}"
    padding: "8px 16px 8px 8px"
    height: "64px"
  field-input:
    backgroundColor: "{colors.rehearsal-paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
  section-label:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
  tabbar:
    height: "64px"
---

# Design System: Sheetmanagement

## Overview

**Creative North Star: "The Stand Folder"**

Every player has a folder on the music stand: their parts, the dates, a pencilled note from the last rehearsal. The app is that folder on the phone. It's quiet and practical, and everything for *my* part is within reach of a thumb. The orchestra's colour is the tab on the folder: it marks where to look and what to press, and it isn't wallpaper. The next date, the answer and one's own part come first. Organisers' tools sit further back and use the same materials.

The density is calm, not sparse. White cards lie on a nearly neutral paper page, lists are inset with hairlines between rows, and there's one primary action per area. The poster world of the Bachkreis (black and gold, the condensed heading face, the logo large and dim behind the greeting) shows up in a few chosen places: page titles, the dark story card on the start page with the season drifting through it, and the date blocks of concerts. The rest stays out of the way.

The whole system is themeable per orchestra. Bachkreis-Gold is the Bachkreis preset's accent. Another orchestra sets its own colour, and the light and dark shades are derived from it so that text and buttons keep 4.5:1. The "plain" look swaps the condensed display face for a classic serif and drops the watermark.

**Key Characteristics:**
- One accent colour per orchestra, used sparingly for actions, the current place and concerts.
- Condensed bold display headings over a system sans for everything you read or tap.
- White cards with a hairline border and a soft, wide shadow on a warm paper-grey page. In dark mode the page is near-black.
- Pill buttons, generous radii, and touch targets of 44px on touch screens.
- Short, soft motion with one curve. Pages rise in, sections unfold, and pressed things give way slightly.
- On phones, a bottom tab bar with five places. On desktop, a top bar.

## Colors

A nearly neutral, slightly warm paper page with ink-dark text, and the orchestra's accent as the only colour that speaks.

### Primary
- **Bachkreis-Gold** (#e6b422): the orchestra's brand colour as configured (`--brand`). It's used at full strength only where it sits on dark: as the accent in dark mode, as the greeting on the black story card, and in the logo. On the light page it's too pale for text.
- **Bachkreis-Gold, deep** (#815c09): the shade derived for the light page (`--accent`), darkened just enough for 4.5:1 on paper and under white text. It's used for primary buttons, links in action rows, focus rings, the active tab, and concert date blocks. The code holds it as a mix, not a hex: the Bachkreis preset sets `accentLight` to `color-mix(in oklab, #e6b422 44%, #3a1f00)`, the same mix `src/app.css` falls back to, and that renders as #815c09. Other orchestras get theirs from `brandColours()` in `src/lib/branding.ts`.
- **Soft gold tint** (the brand mixed at 22% light / 16% dark into transparent, `--accent-soft`): the background for the current tab's pill, secondary buttons, note boxes and the demo banner. A darker brand colour tints less (down to 6%), so accent and muted text keep 4.5:1 on it.
- **Banner gradient** (`--hero-from`, `--hero-to`, `--hero-ink`): the piece banner's fill. In light it runs from the deep accent to the accent mixed 72% with black, under white text. In dark it's a tinted surface (the accent at 30% into the surface, then 12% into the page) under Night Ink, so the banner doesn't glare on the dark page.

### Neutral
- **Rehearsal Paper** (#f4f4f1): the page background in light mode. It's also the field background, so inputs read as set into the card.
- **Sheet White** (#ffffff): cards, lists and dialogs.
- **Stand Grey** (#eeede8): a second surface for tracks (segmented control), pressed rows and hover.
- **Pencil Line** (#e0ded7): borders. Hairlines are this colour at 75% strength.
- **Ink** (#161512) and **Ink, muted** (#625e55): text and secondary text. Muted text keeps 4.5:1 on the paper, on white and on the soft gold tint.
- **Night Stage** (#0b0b0a), **Night Surface** (#161513), **Night Surface, raised** (#201e1b), **Night Line** (#2c2924), **Night Ink** (#f2eee4), **Night Ink, muted** (#a9a293): the same roles in dark mode. **Night Surface, lifted** (#3a362f, `--surface-lifted`) is for a thumb or knob that must stand off its track in dark mode; in light it's Sheet White. **Scrim** (black at 35%, `--scrim`) dims the page behind dialogs, the search sheet and menus. Poster Black (#0b0b0a) is also the ink on gold buttons in dark mode and the story card's background in both modes.

### Status
- **OK** (#2a7548 / night #4fae78), **Warn** (#8f5c0a / night #c98a2c), **Danger** (#b8342a / night #e8695c): answers, missing parts and errors. Each keeps 4.5:1 as text on every surface in its scheme. Messages use them as a 10–12% tint behind normal text, not as large fills.

### Signature colours (calendar only)
- **Calendar Velvet** (#8c1c2b, with darker and lighter shades) and **Calendar Paper** (#fbf7ec): the velvet board and paper stickers of the month view. They are local to the calendar and never appear elsewhere, so they live in `src/lib/components/CalendarView.svelte` as `--velvet` and `--paper`, not in `src/app.css`.

### Named Rules
**The Folder Tab Rule.** The accent marks where to act or where you are: the primary button, the current tab, a concert. If a screen has more gold than that, something is decorating.

**The Derived Shade Rule.** Never put the raw brand colour on the light page as text or as a button fill. Use the derived deep shade, which `src/lib/branding.ts` computes per orchestra so it always reaches 4.5:1.

## Typography

**Display Font:** Barlow Condensed 600/700 (with Arial Narrow, then the system sans), served by the app itself. The "plain" look uses Iowan Old Style / Palatino / Georgia instead.
**Body Font:** the system UI sans (ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto).

**Character:** a narrow, loud poster face for names and titles, and the phone's own face for everything you read or tap, so the app feels at home on each device.

### Hierarchy
- **Headline** (700, clamp 2.5–3.75rem, line-height 1): the greeting on the start page's dark story card, in gold. Only there.
- **Display** (700, clamp 2.125–2.875rem, 1.2): each page's `h1` (Kalender, Notenarchiv, a piece's name).
- **Title** (600, 1.125rem, 1.2, −0.01em): section and card headings (`h2`), in the system sans.
- **Body** (400, 1rem, 1.5): all reading text. The reader's own browser size counts (`font-size: 100%`), and the text size setting on /profil scales the whole page to 112.5% or 125%.
- **Label** (650, 0.75rem, +0.07em, uppercase): small section labels above lists ("NÄCHSTE PROBE", "OKTOBER 2026").

### Named Rules
**The Two Voices Rule.** The condensed face speaks only in page titles and the story card. Buttons, lists, labels and body text always use the system sans. The posters' script (`--font-script`) is for one thing: a concert's own title, on the black band of its page (`EventHead.svelte`, #628), on the start page on the day itself (`ConcertDay.svelte`), in the year's story (`YearStory.svelte`) and in print. Rehearsals, lists and cards never use it, so a concert stands out. The plain look has neither band nor script.

**The Readable Floor Rule.** Everything is in rem so the text size setting reaches it. Nothing anyone reads is smaller than `--text-2xs` (0.75rem). The tab bar labels are the one place held at that floor (12px) at every text size, so five still fit side by side.

**The One Scale Rule.** Every font size is a token from `src/app.css`, never a literal: `--text-2xs` 0.75, `--text-xs` 0.8125, `--text-sm` 0.875, `--text-md` 0.9375, `--text-base` 1, `--text-lg` 1.125, `--text-xl` 1.25, `--text-2xl` 1.5, `--text-3xl` 2, `--text-4xl` 2.25 (rem), plus the fluid `--text-display`, `--text-headline` and `--text-date` for the condensed face and `--text-script` for a concert's title in script. Labels and meta use 2xs–sm, body and controls md–base, card titles lg–xl, big numbers 2xl–4xl. The only exceptions are SVG text drawn in a viewBox's own units and the print programme, which is set in pt.

## Layout

A single centred column, at most 1040px wide (`--content-width`), with a 16px side gutter, 32px above the content (24px on phones) and 48px below. The spacing runs on a 4px base: 4, 8, 12, 16, 24, 32, 48. Cards pad 24px and stack 24–32px apart, and items inside a card sit 8–16px apart.

The page is built from stacked sections, each with a small uppercase label and then a card or an inset list. Two-column arrangements appear only on wide screens and collapse to one column below about 720px.

Breakpoints, as used in the code:
- **960px:** the desktop top bar drops the orchestra's full name.
- **720px:** the main menu moves into the bottom tab bar (64px plus the safe area), the top bar keeps the logo, search and account, and page tops tighten.
- **640, 560 and 480px:** components re-flow (date rows, action rows, grids).

On coarse pointers, buttons grow to 44px and gain wider padding.

**Detail pages with a side column.** A page about one thing with several parts (a trip) puts what the member does on the left and the facts beside it. From 880px a 320px column on the right holds the facts card and the place, and the place sticks below the top bar while the left column scrolls. Below 880px it's one column in the order of need: the facts, then the place, then the member's own answer, then the rest, and the organisers' editing last.

### Named Rules
**The Facts Beside, Doing Left Rule.** On a two-column detail page the left column is for acting (answering, opening the plan or the lists) and the right column only informs. Nothing to tap that changes data sits in the side column.

## Elevation & Depth

The system is a light hybrid: a hairline border carries the shape, and a soft, wide shadow lifts cards a little off the paper. Depth means "this is a thing you can open or use", not hierarchy. The sticky top bar and the bottom tab bar are frosted glass: 78–94% of the page colour with `saturate(1.6) blur(20px)` and a hairline edge. That keeps them the same material as the page instead of a coloured band.

### Shadow Vocabulary
- **Resting** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 20px rgb(0 0 0 / 0.05)`): cards and inset lists. In dark mode it's `0 1px 2px rgb(0 0 0 / 0.3), 0 4px 16px rgb(0 0 0 / 0.25)`.
- **Raised** (`box-shadow: 0 2px 6px rgb(0 0 0 / 0.06), 0 18px 48px rgb(0 0 0 / 0.12)`): dialogs, the search sheet, the tour card and menus. In dark mode it's `0 2px 6px rgb(0 0 0 / 0.4), 0 18px 48px rgb(0 0 0 / 0.5)`.

### Named Rules
**The Paper On Paper Rule.** There are only two levels: resting cards and raised overlays. Don't stack a shadowed card inside a shadowed card. Inner groups use Stand Grey or a hairline instead.

## Shapes

Generous, friendly curves throughout, from one scale of tokens and never a literal: hair (2px) for marks in charts, xs (6px) for small tags and swatches, s (8px) for focus rings, segmented-control thumbs and small chips, control (12px) for fields, answer buttons, date blocks and icon tiles, m (14px) for messages, note boxes and inner panels, and l (20px) for cards and lists. Buttons, the active tab's pill and badges are full pills (`--radius-pill`), and avatars and dots are circles (50%).

Borders are always 1px hairlines in Pencil Line, never heavy outlines. Disclosure sections use a drawn chevron (a 2px corner rotated −45° to 45°) instead of an icon font.

## Components

### Buttons
Calm, round and thumb-sized. They're quiet until touched.
- **Shape:** full pill (999px).
- **Primary:** a deep accent fill with white text (Poster Black text in dark mode), 0.875rem 600 weight, 40px tall with 16px padding. On touch screens it's 44px with 24px padding.
- **Hover / Active:** on hover, brightness goes up 6%. On press, it scales to 0.97 over 0.15s on the shared curve. The focus ring is a 2px accent outline with a 2px offset.
- **Secondary:** the soft gold tint with accent text, for the quieter action next to the primary one.
- **Ghost:** a hairline border with ink text and no fill. On hover it fills with Stand Grey.
- **Small:** 32px tall (36px on touch) with 12px padding, at 0.8125rem.
- **Text actions:** a row of quiet accent-coloured text actions ("Drucken · Bearbeiten"), at least 32px tall, underlined on hover.

### Chips and badges
- **Status chips** ("Antwort fehlt", "Als Nächstes"): small pills with a tinted status or accent background and matching text.
- **Answer buttons** (Ich komme / Vielleicht / Ich kann nicht): three equal tiles in a row, each with an icon above its label, tinted in the status colour once chosen.

### Cards / Containers
- **Corner Style:** 20px.
- **Background:** Sheet White (Night Surface in dark mode).
- **Shadow Strategy:** Resting (see Elevation & Depth).
- **Border:** a 1px hairline.
- **Internal Padding:** 24px.
- **Inset lists:** the same shell with hairlines between rows instead of padding. A pressed row turns Stand Grey at once, before the next page loads.
- **Shared classes:** `src/app.css` holds the shared pieces as `.ui-*` classes: `.ui-card`, `.ui-list`, `.ui-label`, `.ui-actions` and `.ui-disclosure`. `.ui-saved` says what was just saved (with `.warn` when a part of it didn't work), `.ui-placeholder` that there is nothing here yet. For quiet text there is `.ui-muted` (muted colour) and `.ui-hint` (muted and 0.875rem). A component uses these instead of writing its own copy, and keeps a local rule only where it adds something, such as a margin.

### Inputs / Fields
- **Style:** a 1px Pencil Line border, the control radius (12px), a Rehearsal Paper fill (set into the white card), and 9px × 12px padding at 0.9375rem. The label sits above in 0.8125rem 600 muted text.
- **Focus:** a 2px accent outline with a 1px offset. Search boxes move the ring to their wrapper (`:focus-within`).
- **Messages:** OK and error messages are rounded 14px bands with a 10–12% status tint. Info messages use a dashed hairline with muted text.

### Navigation
- **Top bar (all sizes):** sticky, 60px, frosted, with the logo, the orchestra's name, search and account. On desktop the main menu sits here too.
- **Tab bar (below 720px):** fixed to the bottom, 64px plus the safe area, frosted, with five places: Übersicht, Meine Noten, Kalender, Übebereich and Mehr for members; organisers get **Verwaltung** in the Übebereich's place and find the Übebereich under "Mehr". The profile is behind the avatar, and behind the name in "Mehr". Verwaltung is one area for all organiser work: a dashboard (`/verwaltung`) shows the first things waiting, the next dates with their tools, shortcuts, and its three groups as compact lists (name and count, no descriptions; two to a row on phones), and their pages keep the workspace tabs. A group has at most six pages, so its tabs fit on a laptop without scrolling. "Mehr" lists only the members' pages, plus one entry for that area (#185). Each place is an icon over a short label. The current place's icon sits on a soft gold pill that grows in from half width, and its label turns 650 weight.
- **Segmented control:** a Stand Grey track with a white thumb that slides under the active option (a lifted tone in dark mode).

### Date block (signature)
A 52px column with the weekday, day number and month stacked in a block with the control radius (12px), tinted with the event type's tone. Concerts get the full accent fill with contrast text. It's the app's most repeated mark: every list of dates starts with it.

### Piece banner (signature)
A piece's page opens with one card whose top is a banner in the orchestra's colour (`--hero-from` to `--hero-to` at 115°). On it lies the piece's cover, square like a record sleeve, 200px wide (112px on a phone), with a 14px radius, a deep shadow and a hairline of light around it. The cover shows, in this order: the film's or musical's title logo, whole and in its own colours, on paper or on black depending on what it can be read on; the composer's or singer's portrait in full colour; else a small poster for the genre, a cream line drawing before a disc of light on two shades of the genre's own colour. These posters are the one place besides concerts where colours other than the accent appear. A portrait also fills the banner behind the text, large, blurred and darkened to half, so the light text keeps 4.5:1 on any picture. Author and licence of the picture stand under "Angaben". The composer line in 600 (each name a link to their other works) sits over the piece's name in the display face, then the part count with the duration and the programme pills. A medley lists its songs below them, numbered, in two columns where there is room, each composer smaller after the title; from eight songs on it shows six and "Alle 8 Titel zeigen". On a phone these sit beside the cover and the name runs below across the card.

Under the banner come only actions: the member's own part as the page's one large button (52px), and up to three quiet tools (Anhören, Wieder spielen, Bearbeiten), on a phone in one row with the icon over the word. Below the card the page shows one subject at a time, in three tabs across its whole width: "Noten" (rehearsal notes, then the parts, folded behind "Alle 12 Stimmen zeigen" for whoever has a part of their own), "Zum Stück" (recordings, background, details) and "Konzerte". Whatever is new on this page goes into one of these tabs, not between them.

### Story card (signature)
The start page's greeting is always on Poster Black, in both schemes, with a hairline edge so it holds its shape on the dark page. The greeting is in the brand colour at full strength, with no eyebrow above it, and the orchestra's logo sits large and dim (20% opacity) behind it, bleeding off the right edge. The season's drawing sits between the greeting and the logo (see Season marks). It's the one place the poster speaks loudly. On phones it stays short so the next date is still on the first screen.

### Season marks (signature)
Fine line drawings for the time of year, one even stroke (1.5px at any size, round caps) in the brand colour, never characters or cartoons: a fir sprig with a hanging star in Advent, fireworks at New Year, a large snowflake in winter, a cherry twig in flower in spring, sun and a sail on the water in summer, a leafy twig in autumn, a crescent moon and a crossing bat at Halloween. They appear in three places only:
- **Scene:** a composed drawing behind the story card's greeting, in three depths (clear, 62%, 36%). Exactly one thing moves, slowly and evenly: a leaf or a petal falling, snow drifting, the boat rocking, the star swaying on its thread, a firework opening. On a wide card it sits between the greeting and the logo; on a phone it shares the logo's corner and the logo steps back to 10% for it.
- **Ornament:** the season's small mark between two fading hairline rules at the foot of every page, in the accent at 60%, standing still, like the ornament at the end of a chapter.
- **Shoulder:** the same small mark beside the empty-state instruments.

With reduced motion everything stands still. The marks never carry meaning and never appear on working pages.

### Answer dock (signature)
On phones the start page reads at the top and acts at the bottom. The next date's question ("Bist du am Samstag dabei?"), its three answer buttons and a full-width "Meine Noten · <instrument>" button sit in a frosted dock fixed right above the tab bar, in thumb reach. Once answered, it shrinks to one line, and the whole band takes the answer's colour (green, amber or red, at about 15% over the page), with "ändern" on the right. When the next date's card scrolls out of view, the dock slides away, because its answers belong to that date. Toasts rise above it (`--dock-height`). On desktop the same controls sit inside the card. Later dates never get their own answer buttons on the start page, only an answer line that links to the date.

### Concert day
On the day of a concert the member plays, the start page's first card becomes `ConcertDay.svelte`: the concert page's black band with the time left until what comes next as the one big number, then the day's stations on a line (done in OK, the next one in the accent), and what to pack on Stand Grey, to tick off. The greeting gives up its own black band that day, so there is only one. The countdown runs on the device and needs no connection.

### Year story
"Dein Jahr" as a story (`YearStory.svelte`): full screen on phones, a phone-shaped sheet on a laptop. One thing per screen, black and the orchestra's colour in turn, with the posters' emblem and vines. It never goes on by itself: a tap, a swipe, the arrow keys or "Weiter". Numbers count up once and things rise in on the one curve; with reduced motion they are just there. What only the member may see says so and stays off the picture to share.

### Tour card
The tour for new members (`Tour.svelte`, steps in `src/lib/tour/tour.ts`). The welcome is the story card in small with one question and two equal buttons, "Kurzeinstieg" and "Ausführliche Führung", each saying who it's for and how long it takes; neither is the primary one, and the wording describes a preference, never a lack of skill. A step holds one idea: an icon tile with the title, one or two sentences, the progress, the way on. Where to tap goes on Stand Grey below the text, always open in the full guide and behind "Genauer erklären" in the short start. 24px between the card's parts. The page dims behind the card and stays usable; the target stays lit in an accent ring. Without room to grow, the text scrolls and the buttons stay in view.

### Facts card
A card of labelled facts for one event, two to a row: a Label over each value in 600 weight, with a muted line under it where it helps ("noch 14 Tage", "noch 35 frei"). A deadline three days away or closer turns that line Warn at 600. Capacity gets a 6px pill bar on Stand Grey in the accent, OK once full. A description may close the card under a full-width hairline, its text held to 65ch.
- **Countdown:** heads the card on its own row with a hairline below. The number is large (2.25rem, 700, accent, tabular figures) with its label beside it in muted 600 ("24 Tage bis zur Abfahrt"). On the day it's the label alone in the accent ("Heute geht es los"), during the trip it counts the day ("2. Tag von 3"), and afterwards it's gone. It never ticks in hours or seconds.

### Status band
Once a member has answered, the card that asked opens with a band instead of the question: the status colour at 12% behind the sentence in 600, the message radius (14px), and a 32px solid circle in the status colour with the icon on it. Green for coming, amber for the waiting list, muted for a no. The form folds away behind a quiet accent disclosure ("Anmeldung ändern"), so an answered card stays short.

### Concert switcher
On "Meine Noten" the concerts (and a rehearsal asked for) are a row of cards, one per date, and the chosen one's programme shows below. Each card is 64px tall and at most 260px wide, Sheet White with a hairline and the card radius (20px). On the left is a compact Date block, 44px wide with the day number and month (accent fill for a concert, a muted tint for a rehearsal). On the right is the name in 600 and a muted line in 0.8125rem with the date and how far off it is ("5. Jan. 2027 · in 25 Tagen"). The current card takes the accent border, the soft tint and an accent name, like a chosen choice chip. On phones the row bleeds to the screen edges and is swiped, with no scrollbar and snapping to each card's start; the current card opens centred. A tap swaps the programme at once, rising it in over 0.25s, and replaces the URL so the concert can be shared. Without JavaScript each card is a plain link to it.

### Part count
Under the concert's title on "Meine Noten", a 72px pill bar (6px, Stand Grey) and "5 von 5 Stücken mit Stimme" in muted 0.8125rem 600 say how many pieces have the member's part. Pieces the member's instrument doesn't play by the Besetzung ("Flöte spielt hier nicht mit") don't count. The bar is the accent while parts are missing, with a Warn link to the first gap ("1 Stimme fehlt – anzeigen"), and turns OK, with a tick, once every piece has one. The long date is left out while the switcher shows it.

The part to open is each piece's one solid accent button ("Geige II öffnen"), with its tags on a near-white chip inside it. On a phone it comes straight under the piece's name, before the rehearsal notes, so the next concert's first part is on the first screen at 125% text. The notes sit in Stand Grey, not the tint, which stays for what can be tapped. Each piece's number is a 28px circle in the soft tint and accent where a part waits, and Stand Grey and muted where none does; piece names are `h3`. From 720px the part sits on the right of the row, beside the name and notes.

The concert's own actions (Auftrittsmodus, Als eine PDF, Offline speichern) are quiet: secondary, secondary, ghost. From 560px they sit beside the title; on a phone they follow the programme as three equal tiles (icon over label, at least 64px, the control radius), with a one-line hint under them because phones show no tooltips. For a member with two parts, the concert's part pick is one segmented control; a piece's own pick stays folded behind "In diesem Stück anders …" until it differs. Picking a part never answers the concert.
### Choice chips
For a few known values, tapped rather than typed: the roles one comes along as (several), and the days of a trip for arriving later or leaving earlier (one). Full pills, 40px tall (44px on touch), a hairline border on the surface. Chosen: an accent border, the soft tint and accent text, and for several-of a small tick appears. Options that can't go together dim to 40%, such as leaving before arriving. Wherever the possible days are known, these replace the browser's date field, which follows the phone's language instead of the orchestra's.

### Timeline
A day's items run down a 2px Pencil Line: the time on the left (right-aligned, muted 600, tabular figures), a 10px ring on the line, and the item with its kind tag. Travel, meals and free time ring muted, rehearsals ring in the accent with a soft gold tag, and the concert is a solid 14px dot with a solid accent tag. Each day opens with the Date block in its soft gold tint. On phones the time moves above the item, both beside the line.

### Trip pictures
Trips are told like a travel blog. A trip's header (`TripHero.svelte`) turns through our own photos from its album first, then sights of its places; the organisers can choose the first one. The name stands on the lower left, the flag of the country in the lower right corner (44px wide, each in its own proportions, with a 2px white edge), several side by side on a tour. The same flag sits in the corner of the trip's photo in the list. Two trips to the same town never open with the same sight.

Past trips are "Unser Reisetagebuch": posts with a 3:2 photo, the name on it, then the days, the place, up to four lines of the description and how many photos there are. The latest one spans the width from 720px, photo beside text. A past trip's page starts with "So war's", the description at reading width and up to six photos; sign-up and free places are gone.

### Route
The places of a trip in their order down a dotted line (2px dotted Pencil Line), a 12px ring in the accent at each, with the flag before the name and the address in muted text under it. Each place is a button: pointing at it or tapping it fills its ring in Danger, matching the pin on the globe beside it. The globe sits beside the places when the card is full-width and above them in the side column.

### Folding lists
A page of several forms to fill in once (a trip's lists) folds each into a card: a 64px summary row with a 36px status circle (amber tint for still to do, soft gold for taken over from last time, solid OK with a tick for done), the title, a one-line status and the drawn chevron. Only the first unfinished one is open; saving one closes it to a tick and opens the next. A progress bar with "2 von 6 ausgefüllt" sits under the page title.

### Calm by default
Many members are older and not at home in apps, so a page shows what most people came for and folds the rest away. Nothing is removed; it is one tap further, always in the same place.
- **One main action per row.** On "Meine Noten" each piece offers its part to open. The practice list, "Bitte proben" and reporting a problem wait behind "Mehr"; what is already set (on the list, asked for) stays in view.
- **One list instead of many cards.** On the start page everything besides the dates is a row of "Außerdem" (`StartNews.svelte`), three at once and the rest on request. A new idea for the start page is a new row there, not a new card.
- **One place for every page.** The "Mehr" menu lists them all, one big row each on a phone, with a line on what it's for (`t.nav.about`). The start page doesn't repeat it.
- **Planning is one list of areas.** A concert's "Planung" (`PlanningAreas.svelte`) has one row each for programme, rehearsals, sheet music, performers, website and printing: where it stands, what's still open as links, the main job as a button, the rest unfolded in place. A new planning tool goes into its area (`planning-areas.ts`), not below as a section of its own.
- **Saving stays in reach.** Long editors end in `SaveBar.svelte`, which sticks to the bottom while the list scrolls.
- **Not yet is folded.** Drills nobody can start yet, and sharing while it's off, are one line each in the Übebereich.
- **The Übebereich is one start, the next rehearsal and one list.** On top the daily round (for a newcomer the placement test), then the rehearsal's pieces. Everything else is a line of one list (`HubFold.svelte`): the practice list, the single drills, the random piece, "Dein Stand", "Gemeinsam üben", "Einstellungen und Hilfe". Each line has a short fact under its name and folds open in place. The single drills stand open until the daily round is unlocked. A new idea there is a new line, not a new card.
- **Say a thing once.** No "not started yet" with an empty bar beside a "new" badge.

### Small shared pieces
These come from `src/app.css`, so a page never styles its own:
- **The way back:** `<a class="back"><Icon name="back" size={18} />…</a>` above the page title. Pages inside a longer path use `Crumbs.svelte`, which looks the same on phones.
- **A fold outside any card:** `<details class="ui-card ui-disclosure">`, a slim card with the turning chevron. Inside a card, `ui-disclosure` alone.
- **A choice outside a form field:** a bare `<select>` already looks like one in `.field`.
- **A small button:** `btn small`, with `ghost` or `secondary`; no home-made pill.
- **Hints in a field:** `small`, `.hint`, `.meta` or `.ui-hint` inside `.field` are regular weight, never bold like the label.
- **Dates in lists:** `shortDateLabel` ("19. Dez."), never the stored "2026-12-19".

### Calendar month (signature)
The month view is a velvet board with paper stickers for rehearsals, the Generalprobe and concerts, each carrying the logo. It's the app's one skeuomorphic moment and stays inside the calendar.

### Print (Programmzettel and Programmheft)

What the audience gets looks like the concert's poster, and the website's posters (bachkreis-seite, `src/lib/poster.ts`) follow the same rules. Change one, look at the other.

- **Cover** (`src/lib/components/print/Cover.svelte`): one A4 sheet without margins. The orchestra's name on top, the title, then the day in large capitals as the second thing to read from afar, then the place. The emblem stands huge behind the title and fades out below the date: nothing runs behind small text. Its sizes are shares of the sheet (`cqw`), so the preview is the print.
- **Title** (`ArchTitle.svelte`, `src/lib/print/arch.ts`): the script (`--font-script`) on a gentle arch, thickened so it carries. Once per document, never for text to be read. Long titles take two lines.
- **Vine** (`Vine.svelte`): top left and bottom right, from the orchestra's printed posters, quieter than the text.
- **Three covers**: the orchestra's colour (`accentPrint` in the preset, else the accent), black, and black lines only for the copier. The last one has no grey areas, so it survives copying onto coloured paper.
- **Inside**: Barlow Condensed for titles and the programme, the system sans for the texts to read.
- The "plain" look drops the vine and the emblem behind, and sets the title in its serif.
- **Invitation** (`src/lib/print/invite-poster.ts`): the same poster as a picture for messengers, 1080 wide, drawn in the browser; members send it from the concert's page. No code to scan and no web address: whoever gets it has it on their phone. A status keeps 250 px free at the top and bottom, where the messenger puts its buttons.
- Setlist, Moderation and Musikfolge are working papers and stay plain.

## Do's and Don'ts

### Do:
- **Do** build every page from the tokens in `src/app.css`. A theme is one block there, and another orchestra's accent must flow through untouched.
- **Do** use the derived deep accent (`--accent`) for text and fills on light pages, and keep `--brand` for dark backgrounds.
- **Do** give every tappable thing at least 44px on touch screens (`--tap`), and 32px minimum for text actions.
- **Do** put the next date, the answer and the member's own part on the first phone screen before anything else.
- **Do** use the one motion curve (`cubic-bezier(0.2, 0.8, 0.2, 1)`) at 0.15s for state changes and about 0.25s for page and section transitions.
- **Do** check both schemes and the 125% text size before calling a screen done.
- **Do** let members tap a known value (a day of the trip, a role) instead of typing it, and fold away what's already answered.

### Don't:
- **Don't** put a small uppercase label above a page or card title. The back link already names where the page belongs ("‹ Probenwochenende Haltern").
- **Don't** use the condensed display face for buttons, labels or body text.
- **Don't** put the raw brand colour as text on the light page, or hard-code Bachkreis-Gold outside the preset.
- **Don't** add thick one-sided colour stripes to cards or chips. Use a tint, a full hairline or a small dot to mark a type.
- **Don't** set readable text below 0.75rem, or in px where it should follow the text size setting.
- **Don't** nest a shadowed card inside a shadowed card.
- **Don't** use bouncy or elastic easing. Every transition, the segmented control's thumb included, runs on the one curve. The only looping motion is the season's scene, and it stops with reduced motion.
- **Don't** write a colour, size or radius as a literal in a component. Use the tokens in `src/app.css`; the tuner and metronome drawings, which paint their own wood, brass and dial, are the only exception.
